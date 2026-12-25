import type { AreaRecommendation } from '@where2open/contracts';
import { NextIntlClientProvider } from 'next-intl';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import en from '../../../messages/en.json';
import RecommendationBlock from './RecommendationBlock';

vi.mock('../../lib/use-display', () => ({ useDisplay: () => ({ number: (value: number) => value.toLocaleString('en-US') }) }));

const base: AreaRecommendation = {
  kind: 'restaurant',
  level: 'worth_a_look',
  preview: true,
  headline: 'Worth a look: fewer restaurants are mapped here than the citywide rate.',
  evidence: [
    { field: 'population', label: 'Residents (model estimate, WorldPop 2020)', value: 21000 },
    { field: 'dataCoverage', label: 'OpenStreetMap coverage here', value: 'High' },
  ],
  verify: ['Lunch and dinner foot traffic (the data has none).', 'Rent, lease terms and parking.'],
  confidence: 'medium',
};

const render = (r: AreaRecommendation) =>
  renderToStaticMarkup(
    <NextIntlClientProvider locale="en" messages={en} timeZone="Asia/Phnom_Penh">
      <RecommendationBlock recommendation={r} />
    </NextIntlClientProvider>,
  );

describe('RecommendationBlock', () => {
  it('shows the headline, the confidence, the preview badge and the evidence it rests on', () => {
    const html = render(base);
    expect(html).toContain('Worth a look: fewer restaurants are mapped here');
    expect(html).toContain('Preview');
    expect(html).toContain('Confidence: medium');
    expect(html).toContain('Residents (model estimate, WorldPop 2020)');
    expect(html).toContain('21,000');
    expect(html).toContain('High');
  });

  it('always shows what to verify, and says it is not a forecast', () => {
    const html = render(base);
    expect(html).toContain('Lunch and dinner foot traffic');
    expect(html).toContain('Rent, lease terms and parking.');
    expect(html).toMatch(/not a forecast/i);
  });

  it('shows no preview badge for a calibrated type and no verdict in plain words', () => {
    const html = render({ ...base, preview: false, level: 'no_verdict', confidence: 'low', headline: 'No reading for cafés here.' });
    expect(html).not.toContain('Preview');
    expect(html).toContain('No verdict');
    expect(html).toContain('Confidence: low');
  });
});
