import type { CityReference } from './types.js';

export function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function cityReference(values: Array<number | null>): CityReference | null {
  const vals = values.filter((v): v is number => v !== null && Number.isFinite(v)).sort((a, b) => a - b);
  if (!vals.length) return null;
  const q = (f: number) => vals[Math.min(vals.length - 1, Math.floor(f * (vals.length - 1)))];
  return { p10: q(0.1), p50: q(0.5), p75: q(0.75), p90: q(0.9), p98: q(0.98), n: vals.length };
}

export function relativeScore(value: number, ref: CityReference): number | null {
  const lo = Math.log(1 + ref.p10);
  const hi = Math.log(1 + ref.p98);
  if (hi - lo < 1e-9) return null;
  return clamp((100 * (Math.log(1 + value) - lo)) / (hi - lo), 0, 100);
}
