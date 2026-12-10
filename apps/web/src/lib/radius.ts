import { DEFAULT_RADIUS_M, SUPPORTED_RADII_M, radiusLabel } from '@where2open/scoring';

const HINT: Partial<Record<number, string>> = {
  100: 'very small',
  300: 'a few minutes on foot',
  500: 'a short walk',
  1000: 'recommended for cafés',
  5000: 'very wide',
  10000: 'very wide',
};

export interface RadiusOption {
  value: number;
  label: string;
}

/** Built from the shared list in `@where2open/scoring`, so the dropdown and the API can never disagree. */
export const RADIUS_OPTIONS: RadiusOption[] = SUPPORTED_RADII_M.map((value) => ({
  value,
  label: HINT[value] ? `${radiusLabel(value)} (${HINT[value]})` : radiusLabel(value),
}));

export const RECOMMENDED_TEXT = `Our recommended catchment for cafés is ${radiusLabel(DEFAULT_RADIUS_M)}. Other radii are for exploring, and the app warns where the score is less reliable.`;
