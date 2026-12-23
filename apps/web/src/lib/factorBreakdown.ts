import { FACTOR_KEYS, type AnalysisResult, type FactorKey } from './types';

export interface BreakdownRow {
  key: FactorKey;
  status: 'ok' | 'missing';
  score: number | null;
  /** The configured weight in percent. */
  weight: number;
  /** The share it really has after the factors without data are left out (0 to 1). */
  share: number;
  /** Score times share. The points of all factors add up to the unrounded total. */
  points: number | null;
}

export interface Breakdown {
  rows: BreakdownRow[];
  points: number | null;
  missing: FactorKey[];
}

/** Splits a stored result into what each factor contributed. A factor without data is left out, never scored as 0. */
export function factorBreakdown(result: Pick<AnalysisResult, 'factors'>): Breakdown {
  const rows: BreakdownRow[] = FACTOR_KEYS.map((key) => {
    const f = result.factors[key];
    const ok = f.status === 'ok' && f.score !== null;
    return {
      key,
      status: ok ? 'ok' : 'missing',
      score: ok ? f.score : null,
      weight: f.weight,
      share: ok ? f.effectiveWeight : 0,
      points: ok ? (f.score as number) * f.effectiveWeight : null,
    };
  });
  const present = rows.filter((r) => r.points !== null);
  return {
    rows,
    points: present.length ? present.reduce((sum, r) => sum + (r.points as number), 0) : null,
    missing: rows.filter((r) => r.status === 'missing').map((r) => r.key),
  };
}
