import { describe, expect, it } from 'vitest';
import { factorBreakdown } from './factorBreakdown';
import type { AnalysisResult, FactorKey } from './types';

type Spec = Partial<Record<FactorKey, { score: number | null; weight: number; effectiveWeight: number }>>;

function result(spec: Spec): Pick<AnalysisResult, 'factors'> {
  const keys: FactorKey[] = ['population', 'target', 'competition', 'accessibility', 'facilities'];
  const factors = Object.fromEntries(
    keys.map((k) => {
      const f = spec[k] ?? { score: null, weight: 0, effectiveWeight: 0 };
      return [k, { score: f.score, status: f.score === null ? 'missing' : 'ok', weight: f.weight, effectiveWeight: f.effectiveWeight, raw: null, flags: [], missingReason: null }];
    }),
  );
  return { factors } as unknown as Pick<AnalysisResult, 'factors'>;
}

describe('factorBreakdown', () => {
  it('turns each factor into points that add up to the weighted total', () => {
    const b = factorBreakdown(
      result({
        population: { score: 90, weight: 25, effectiveWeight: 0.25 },
        target: { score: 80, weight: 25, effectiveWeight: 0.25 },
        competition: { score: 60, weight: 20, effectiveWeight: 0.2 },
        accessibility: { score: 70, weight: 15, effectiveWeight: 0.15 },
        facilities: { score: 50, weight: 15, effectiveWeight: 0.15 },
      }),
    );
    expect(b.rows.map((r) => r.key)).toEqual(['population', 'target', 'competition', 'accessibility', 'facilities']);
    expect(b.rows[0]).toMatchObject({ score: 90, share: 0.25, points: 22.5 });
    expect(b.points).toBeCloseTo(22.5 + 20 + 12 + 10.5 + 7.5, 6);
    expect(b.missing).toEqual([]);
  });

  it('leaves a missing factor out and uses the re-scaled shares of the others', () => {
    const b = factorBreakdown(
      result({
        population: { score: 80, weight: 25, effectiveWeight: 0.5 },
        target: { score: 60, weight: 25, effectiveWeight: 0.5 },
        competition: { score: null, weight: 20, effectiveWeight: 0 },
      }),
    );
    const missing = b.rows.find((r) => r.key === 'competition')!;
    expect(missing).toMatchObject({ status: 'missing', score: null, share: 0, points: null });
    expect(b.missing).toContain('competition');
    expect(b.points).toBeCloseTo(40 + 30, 6);
  });

  it('has no total when no factor has data, and never counts a missing factor as 0', () => {
    const b = factorBreakdown(result({}));
    expect(b.points).toBeNull();
    expect(b.rows.every((r) => r.points === null)).toBe(true);
    expect(b.missing).toHaveLength(5);
  });
});
