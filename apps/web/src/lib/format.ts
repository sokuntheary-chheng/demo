import type { NumberFormat } from '@where2open/contracts';
import { formatNumber } from './display-format';
import type { AnalysisResult, FactorKey } from './types';

/** The shape of a next-intl translator, kept loose so these helpers stay pure and easy to test. */
export type Translate = (key: string, values?: Record<string, string | number>) => string;

export const PIN_LETTERS = 'ABCDEFGH';

export const num = (n: number, format: NumberFormat = 'comma_dot') => formatNumber(Math.round(n), format);

const MISSING_CODES = ['no-data', 'no-types-configured', 'thin-coverage', 'no-variation', 'no-reference'];

export function missingText(t: Translate, code: string | undefined): string {
  const known = MISSING_CODES.includes(code ?? 'no-data') ? (code ?? 'no-data') : 'other';
  return t(`Evidence.missing.${known}`);
}

/** Plain-language evidence line for one factor, built only from the stored result. */
export function evidenceText(
  t: Translate,
  result: AnalysisResult,
  key: FactorKey,
  numberFormat: NumberFormat = 'comma_dot',
): string {
  const f = result.factors[key];
  const radius = result.radiusM;
  if (f.status === 'missing') return t('Evidence.leftOut', { reason: missingText(t, f.missingReason?.code) });
  const raw = f.raw;
  switch (key) {
    case 'population':
    case 'target':
    case 'competition':
    case 'facilities':
      return t(`Evidence.${key}`, { value: num(raw as number, numberFormat), radius });
    case 'accessibility': {
      const a = raw as { roadM: number | null; roadKm: number | null; bus: number | null };
      const parts = [a.roadM === null ? t('Evidence.noRoad') : t('Evidence.nearestRoad', { value: num(a.roadM, numberFormat) })];
      if (a.roadKm !== null) parts.push(t('Evidence.roadKm', { value: a.roadKm.toFixed(1), radius }));
      if (a.bus !== null) parts.push(t('Evidence.busStops', { count: a.bus }));
      return `${parts.join(', ')}.`;
    }
  }
}

const FLAGS = ['none-mapped', 'crowded'];

export function flagText(t: Translate, flag: string): string | null {
  return FLAGS.includes(flag) ? t(`Evidence.flags.${flag}`) : null;
}

const CONFIDENCE_CODES = [
  'all-open-data',
  'thin-osm',
  'one-factor-missing',
  'many-factors-missing',
  'custom-generic-model',
];

export function confidenceText(t: Translate, code: string): string {
  return CONFIDENCE_CODES.includes(code) ? t(`Evidence.confidence.${code}`) : '';
}

/** Colour band for a 0-100 score. Pairs with the number, so colour is never the only signal. */
export function scoreBand(score: number | null): 'none' | 'low' | 'mid' | 'high' {
  if (score === null) return 'none';
  if (score >= 65) return 'high';
  if (score >= 45) return 'mid';
  return 'low';
}
