import type { RunResultsView, RunView } from '@where2open/contracts';
import { NextIntlClientProvider } from 'next-intl';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import en from '../../../messages/en.json';
import DataUsedCard from './DataUsedCard';

const run = { summary: { radiusM: 1500, cells: { scored: 120 } } } as unknown as RunView;

function render(results: Partial<RunResultsView>): string {
  const full = { run, sites: [], existing: null, provenance: [], modelVersion: null, ...results } as RunResultsView;
  return renderToStaticMarkup(
    <NextIntlClientProvider locale="en" messages={en} timeZone="Asia/Phnom_Penh">
      <DataUsedCard run={run} results={full} />
    </NextIntlClientProvider>,
  );
}

const PLACES = {
  dataset: 'places',
  source: 'OpenStreetMap contributors',
  version: '2026-11-24',
  licence: 'ODbL 1.0',
  retrievedAt: '2026-11-24',
  limitations: 'Coverage is uneven.',
};

describe('DataUsedCard', () => {
  it('lists each dataset with what it was used for, source, licence, version and retrieval date', () => {
    const html = render({ provenance: [PLACES], modelVersion: 'w2o-1' });
    expect(html).toContain('How this analysis was made');
    expect(html).toContain('Places (OpenStreetMap)');
    expect(html).toContain('Competitors, customer-magnet places, facilities and bus stops');
    expect(html).toContain('OpenStreetMap contributors');
    expect(html).toContain('ODbL 1.0');
    expect(html).toContain('2026-11-24');
    expect(html).toContain('Coverage is uneven.');
  });

  it('shows the radius, the model and how many places were scored, from the run itself', () => {
    const html = render({ provenance: [PLACES], modelVersion: 'w2o-1' });
    expect(html).toContain('Scored within 1.5 km of each site');
    expect(html).toContain('Scoring model w2o-1');
    expect(html).toContain('120 candidate places scored');
  });

  it('says the three kinds of information are kept apart and that small streets never change a score', () => {
    const html = render({ provenance: [PLACES] });
    expect(html).toContain('open data');
    expect(html).toContain('your own input');
    expect(html).toContain('calculated results');
    expect(html).toContain('never change a score');
  });

  it('says plainly when the sources were not stored, and invents none', () => {
    const html = render({ provenance: [] });
    expect(html).toContain('The data sources are not stored for this analysis.');
    expect(html).not.toContain('ODbL');
  });

  it('shows an unknown dataset by its own name without a made-up description', () => {
    const html = render({ provenance: [{ ...PLACES, dataset: 'future_dataset', limitations: null }] });
    expect(html).toContain('future_dataset');
    expect(html).not.toContain('Used for');
  });
});
