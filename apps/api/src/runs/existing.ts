import type { FactorKey } from '@where2open/scoring';

/** The same cut-offs the stored analyses use: 65 and above is a strength, below 45 is a weak point. */
export const STRONG_FROM = 65;
export const WEAK_BELOW = 45;

export function factorLists(scores: Partial<Record<FactorKey, number | null>>): { strengths: FactorKey[]; weaknesses: FactorKey[] } {
  const entries = Object.entries(scores) as Array<[FactorKey, number | null | undefined]>;
  return {
    strengths: entries.filter(([, v]) => typeof v === 'number' && v >= STRONG_FROM).map(([k]) => k),
    weaknesses: entries.filter(([, v]) => typeof v === 'number' && v < WEAK_BELOW).map(([k]) => k),
  };
}

/** Competitors for every 10,000 residents inside the radius, to one decimal. Null when either number is missing. */
export function perTenThousand(competitors: number | null, residents: number | null): number | null {
  if (competitors === null || residents === null || residents <= 0) return null;
  return Math.round((competitors / residents) * 10_000 * 10) / 10;
}
