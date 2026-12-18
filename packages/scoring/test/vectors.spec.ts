import { describe, expect, it } from '@jest/globals';
import { readFileSync } from 'node:fs';
import { FACTOR_KEYS, scorePoint, type Confidence, type FactorKey, type ScoringInput } from '../src/index.js';

interface VectorCase {
  name: string;
  input: ScoringInput;
  expected: {
    score: number | null;
    confidence: Confidence;
    missingFactors: FactorKey[];
    factors: Record<FactorKey, { status: 'real' | 'missing'; value: number | null; effectiveWeight: number }>;
  };
}

const vectors = JSON.parse(
  readFileSync(new URL('./vectors/0proto-analyses.json', import.meta.url), 'utf8'),
) as { cases: VectorCase[] };

const TOLERANCE = 0.01;

describe('0proto test vectors (urbanscope-5f-v1 behaviour, renamed where2open-5f-v1)', () => {
  it('has a meaningful number of cases covering missing factors', () => {
    expect(vectors.cases.length).toBeGreaterThanOrEqual(90);
    expect(vectors.cases.some((c) => c.expected.missingFactors.length > 0)).toBe(true);
  });

  it.each(vectors.cases.map((c) => [c.name, c] as const))('%s', (_name, c) => {
    const result = scorePoint(c.input);

    expect(result.missingFactors).toEqual(c.expected.missingFactors);
    expect(result.confidence).toBe(c.expected.confidence);
    if (c.expected.score === null) {
      expect(result.score).toBeNull();
    } else {
      expect(Math.abs((result.score as number) - c.expected.score)).toBeLessThanOrEqual(TOLERANCE);
    }
    for (const key of FACTOR_KEYS) {
      const got = result.factors.find((f) => f.key === key)!;
      const want = c.expected.factors[key];
      expect(got.status).toBe(want.status);
      if (want.value === null) {
        expect(got.value).toBeNull();
      } else {
        expect(Math.abs((got.value as number) - want.value)).toBeLessThanOrEqual(TOLERANCE);
      }
      expect(Math.abs(got.effectiveWeight - want.effectiveWeight)).toBeLessThanOrEqual(1e-9);
    }
  });
});
