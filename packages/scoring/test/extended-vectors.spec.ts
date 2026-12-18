import { describe, expect, it } from '@jest/globals';
import { readFileSync } from 'node:fs';
import { FACTOR_KEYS, SUPPORTED_RADII_M, isParityRadius, scorePoint, type FactorKey, type ScoringInput } from '../src/index.js';

interface Case {
  name: string;
  input: ScoringInput;
  expected: {
    score: number | null;
    confidence: string;
    missingFactors: FactorKey[];
    factors: Record<FactorKey, { status: string; value: number | null; effectiveWeight: number }>;
  };
}

const file = JSON.parse(readFileSync(new URL('./vectors/extended-radius.json', import.meta.url), 'utf8')) as {
  label: string;
  note: string;
  cases: Case[];
};

const EXTENDED = SUPPORTED_RADII_M.filter((r) => !isParityRadius(r));

describe('extended radius vectors (extended radius, no 0proto parity)', () => {
  it('say plainly that they come from our own engine, not from 0proto', () => {
    expect(file.label).toBe('extended radius, no 0proto parity');
    expect(file.note).toMatch(/does not prove agreement with 0proto/);
  });

  it('cover every extended radius and no parity radius', () => {
    const radii = [...new Set(file.cases.map((c) => c.input.radius))].sort((a, b) => a - b);
    expect(radii).toEqual(EXTENDED);
    expect(file.cases.length).toBeGreaterThanOrEqual(EXTENDED.length * 5);
  });

  it('carry a population reference for every case, so the population factor is scored, not left out', () => {
    for (const c of file.cases) {
      expect(c.input.populationReference).toBeTruthy();
      expect(c.expected.factors.population.status).toBe('real');
    }
  });

  it.each(file.cases.map((c) => [c.name, c] as const))('regression: %s', (_name, c) => {
    const result = scorePoint(c.input);
    expect(result.missingFactors).toEqual(c.expected.missingFactors);
    expect(result.confidence).toBe(c.expected.confidence);
    expect(Math.abs((result.score as number) - (c.expected.score as number))).toBeLessThanOrEqual(0.01);
    for (const key of FACTOR_KEYS) {
      const got = result.factors.find((f) => f.key === key)!;
      expect(got.status).toBe(c.expected.factors[key].status);
      expect(got.value).toBe(c.expected.factors[key].value);
    }
  });

  it('are not the parity vectors: they contain no 0proto radius', () => {
    expect(file.cases.some((c) => isParityRadius(c.input.radius))).toBe(false);
  });
});
