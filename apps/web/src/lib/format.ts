import type { AnalysisResult, FactorKey } from './types';

export const FACTOR_LABEL: Record<FactorKey, string> = {
  population: 'Population',
  target: 'Target customers',
  competition: 'Competition',
  accessibility: 'Accessibility',
  facilities: 'Commercial facilities',
};

export const PIN_LETTERS = 'ABCDEFGH';

const nf = new Intl.NumberFormat('en-US');
export const num = (n: number) => nf.format(Math.round(n));

const MISSING_REASON: Record<string, string> = {
  'no-data': 'the required data is not loaded',
  'no-types-configured': 'this business type has no place types defined for it',
  'thin-coverage': 'too few places of this kind are mapped citywide',
  'no-variation': 'the city data has too little variation to scale it',
  'no-reference': 'no city reference could be computed',
};

export function missingText(code: string | undefined): string {
  return MISSING_REASON[code ?? 'no-data'] ?? 'there is no usable data';
}

/** Plain-language evidence line for one factor, built only from the stored result. */
export function evidenceText(result: AnalysisResult, key: FactorKey): string {
  const f = result.factors[key];
  const r = result.radiusM;
  if (f.status === 'missing') return `Left out: ${missingText(f.missingReason?.code)}.`;
  const raw = f.raw;
  switch (key) {
    case 'population':
      return `About ${num(raw as number)} residents within ${r} m (WorldPop 2020 estimate).`;
    case 'target':
      return `${num(raw as number)} customer-magnet places within ${r} m.`;
    case 'competition':
      return `${num(raw as number)} mapped competitors within ${r} m.`;
    case 'facilities':
      return `${num(raw as number)} mapped commercial places within ${r} m.`;
    case 'accessibility': {
      const a = raw as { roadM: number | null; roadKm: number | null; bus: number | null };
      const parts = [a.roadM === null ? 'No mapped major road within 500 m' : `Nearest major road ${num(a.roadM)} m away`];
      if (a.roadKm !== null) parts.push(`${a.roadKm.toFixed(1)} km of major road within ${r} m`);
      if (a.bus !== null) parts.push(`${a.bus} mapped bus stops`);
      return `${parts.join(', ')}.`;
    }
  }
}

export function flagText(flag: string): string | null {
  if (flag === 'none-mapped') return 'None mapped: that can mean untapped demand or no demand, so it scores low on purpose.';
  if (flag === 'crowded') return 'Well above the city busy level: crowded.';
  return null;
}

export const CONFIDENCE_TEXT: Record<string, string> = {
  'all-open-data': 'All five factors come from open data.',
  'thin-osm': 'All five factors are present, but OpenStreetMap is thin for some place types.',
  'one-factor-missing': 'One factor had no usable data and was left out.',
  'many-factors-missing': 'Several factors had no usable data, so this rests on partial evidence.',
  'custom-generic-model': 'This business type uses a generic model.',
};

/** Colour band for a 0-100 score. Pairs with the number, so colour is never the only signal. */
export function scoreBand(score: number | null): 'none' | 'low' | 'mid' | 'high' {
  if (score === null) return 'none';
  if (score >= 65) return 'high';
  if (score >= 45) return 'mid';
  return 'low';
}
