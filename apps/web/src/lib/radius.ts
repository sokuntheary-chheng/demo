import { DEFAULT_RADIUS_M, SUPPORTED_RADII_M, radiusLabel } from '@where2open/scoring';
import type { Translate } from './format';

const HINTED: readonly number[] = [50, 100, 300, 500, 1000, 5000, 10000];

export interface RadiusOption {
  value: number;
  label: string;
}

/** Built from the shared list in `@where2open/scoring`, so the dropdown and the API can never disagree. */
export function radiusOptions(t: Translate): RadiusOption[] {
  return SUPPORTED_RADII_M.map((value) => ({
    value,
    label: HINTED.includes(value) ? `${radiusLabel(value)} (${t(`Radius.hint${value}`)})` : radiusLabel(value),
  }));
}

export function recommendedText(t: Translate): string {
  return t('Controls.radiusRecommended', { radius: radiusLabel(DEFAULT_RADIUS_M) });
}
