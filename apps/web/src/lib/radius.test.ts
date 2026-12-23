import { DEFAULT_RADIUS_M, SUPPORTED_RADII_M, radiusNote } from '@where2open/scoring';
import { createTranslator } from 'next-intl';
import { describe, expect, it } from 'vitest';
import en from '../../messages/en.json';
import { radiusOptions, recommendedText } from './radius';

const t = createTranslator({ locale: 'en', messages: en }) as unknown as (
  key: string,
  values?: Record<string, string | number>,
) => string;
const RADIUS_OPTIONS = radiusOptions(t);

describe('radius options', () => {
  it('come from the shared constant, in order, so the web and the API cannot disagree', () => {
    expect(RADIUS_OPTIONS.map((o) => o.value)).toEqual([...SUPPORTED_RADII_M]);
    expect(RADIUS_OPTIONS).toHaveLength(10);
  });

  it('label metres and kilometres and mark 1 km as recommended', () => {
    expect(RADIUS_OPTIONS.map((o) => o.label)).toEqual([
      '50 m (a few steps)',
      '100 m (very small)',
      '300 m (a few minutes on foot)',
      '500 m (a short walk)',
      '1 km (recommended for cafés)',
      '1.5 km',
      '2 km',
      '3 km',
      '5 km (very wide)',
      '10 km (very wide)',
    ]);
    expect(RADIUS_OPTIONS.find((o) => o.value === DEFAULT_RADIUS_M)?.label).toMatch(/recommended/);
    expect(recommendedText(t)).toMatch(/1 km/);
  });

  it('show a warning for 50 m, 100 m, 5 km and 10 km only', () => {
    const warned = RADIUS_OPTIONS.filter((o) => radiusNote(o.value)).map((o) => o.value);
    expect(warned).toEqual([50, 100, 5000, 10000]);
  });
});
