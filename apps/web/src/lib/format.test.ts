import { describe, expect, it } from 'vitest';
import { createTranslator } from 'next-intl';
import en from '../../messages/en.json';
import { evidenceText, flagText, missingText, num, scoreBand, type Translate } from './format';
import { parseRichText } from './richtext';
import { bboxParam, popColor, POP_STEPS } from './geo';
import { freeLetter, inPinOrder, sitesFromResults, type Site } from './sites';
import type { AnalysisResult, FactorView } from './types';

const t = createTranslator({ locale: 'en', messages: en }) as unknown as Translate;
const view = (over: Partial<FactorView>): FactorView => ({
  score: 50,
  status: 'ok',
  weight: 20,
  effectiveWeight: 0.2,
  raw: 10,
  flags: [],
  missingReason: null,
  ...over,
});
const result = (factors: Partial<AnalysisResult['factors']>): AnalysisResult =>
  ({
    radiusM: 1000,
    factors: {
      population: view({ raw: 66243.3 }),
      target: view({}),
      competition: view({ raw: 117 }),
      accessibility: view({ raw: { roadM: 48.4, roadKm: 23.41, bus: 20 } }),
      facilities: view({ raw: 1230 }),
      ...factors,
    },
  }) as AnalysisResult;

describe('evidenceText', () => {
  it('describes each factor from the stored raw evidence', () => {
    const r = result({});
    expect(evidenceText(t, r, 'population')).toBe('About 66,243 residents within 1000 m (WorldPop 2020 estimate).');
    expect(evidenceText(t, r, 'competition')).toBe('117 mapped competitors within 1000 m.');
    expect(evidenceText(t, r, 'facilities')).toBe('1,230 mapped commercial places within 1000 m.');
    expect(evidenceText(t, r, 'accessibility')).toBe(
      'Nearest major road 48 m away, 23.4 km of major road within 1000 m, 20 mapped bus stops.',
    );
  });

  it('says a factor was left out instead of showing 0', () => {
    const r = result({
      population: view({ score: null, status: 'missing', raw: null, missingReason: { code: 'thin-coverage' } }),
    });
    expect(evidenceText(t, r, 'population')).toBe('Left out: too few places of this kind are mapped citywide.');
  });

  it('handles a point with no road in range', () => {
    const r = result({ accessibility: view({ raw: { roadM: null, roadKm: null, bus: 0 } }) });
    expect(evidenceText(t, r, 'accessibility')).toBe('No mapped major road within 500 m, 0 mapped bus stops.');
  });
});

describe('small helpers', () => {
  it('formats numbers with thousands separators', () => expect(num(1234567.4)).toBe('1,234,567'));
  it('bands scores and treats null as no band', () => {
    expect([scoreBand(null), scoreBand(10), scoreBand(45), scoreBand(65)]).toEqual(['none', 'low', 'mid', 'high']);
  });
  it('explains flags and unknown reasons', () => {
    expect(flagText(t, 'none-mapped')).toMatch(/untapped demand or no demand/);
    expect(flagText(t, 'other')).toBeNull();
    expect(missingText(t, undefined)).toBe('the required data is not loaded');
    expect(missingText(t, 'unknown-code')).toBe('there is no usable data');
  });
});

describe('parseRichText', () => {
  it('splits bold and bullets without producing HTML', () => {
    const blocks = parseRichText('Ranked:\n• **Site A**: 86/100\n<script>alert(1)</script>');
    expect(blocks[0]).toEqual({ kind: 'p', inlines: [{ text: 'Ranked:', bold: false }] });
    expect(blocks[1]).toEqual({
      kind: 'li',
      inlines: [
        { text: 'Site A', bold: true },
        { text: ': 86/100', bold: false },
      ],
    });
    expect(blocks[2].inlines[0].text).toBe('<script>alert(1)</script>');
  });

  it('skips blank lines', () => expect(parseRichText('a\n\n\nb')).toHaveLength(2));
});

describe('geo helpers', () => {
  it('formats a bbox as west,south,east,north', () => {
    expect(bboxParam({ west: 104.9, south: 11.5, east: 105, north: 11.6, zoom: 12 })).toBe(
      '104.90000,11.50000,105.00000,11.60000',
    );
  });
  it('colours population by step', () => {
    expect(popColor(0)).toBe(POP_STEPS[0].color);
    expect(popColor(39)).toBe(POP_STEPS[1].color);
    expect(popColor(250)).toBe(POP_STEPS[4].color);
  });
});

describe('pins', () => {
  const site = (letter: string, id: string | null): Site => ({
    key: letter,
    letter,
    lng: 0,
    lat: 0,
    radiusM: 1000,
    typeId: 't',
    status: 'ready',
    result: id ? ({ id } as AnalysisResult) : undefined,
  });
  it('reuses the first free letter', () => {
    expect(freeLetter([site('A', 'a'), site('C', 'c')])).toBe('B');
    expect(freeLetter('ABCDEFGH'.split('').map((l) => site(l, l)))).toBeNull();
  });
  it('orders compared sites by pin letter and ignores unscored pins', () => {
    const sites = [site('C', 'c'), site('A', 'a'), site('B', null)];
    expect(inPinOrder(sites, ['c', 'a', 'b']).map((s) => s.letter)).toEqual(['A', 'C']);
  });
});

describe('sitesFromResults', () => {
  const result = (id: string, lng = 104.9): AnalysisResult =>
    ({
      id,
      label: `Demo candidate: ${id}`,
      radiusM: 1000,
      location: { lng, lat: 11.55 },
      businessType: { id: 'specialty-cafe', name: 'Specialty Café', isTuned: true },
    }) as AnalysisResult;
  const key = () => {
    let n = 0;
    return () => `k${++n}`;
  };

  it('adds ready pins with the next free letters and keeps the result', () => {
    const { added, skipped } = sitesFromResults([], [result('a'), result('b'), result('c')], key());
    expect(added.map((s) => [s.letter, s.status, s.radiusM, s.typeId])).toEqual([
      ['A', 'ready', 1000, 'specialty-cafe'],
      ['B', 'ready', 1000, 'specialty-cafe'],
      ['C', 'ready', 1000, 'specialty-cafe'],
    ]);
    expect(added[0].result?.id).toBe('a');
    expect(skipped).toBe(0);
  });

  it('skips analyses that are already on the map, so loading twice adds nothing', () => {
    const first = sitesFromResults([], [result('a'), result('b')], key());
    const again = sitesFromResults(first.added, [result('a'), result('b'), result('c')], key());
    expect(again.added.map((s) => [s.letter, s.result?.id])).toEqual([['C', 'c']]);
    expect(again.skipped).toBe(2);
  });

  it('stops when all eight letters are used', () => {
    const full = sitesFromResults(
      [],
      Array.from({ length: 8 }, (_, i) => result(`x${i}`)),
      key(),
    ).added;
    const more = sitesFromResults(full, [result('extra')], key());
    expect(more.added).toEqual([]);
    expect(more.skipped).toBe(1);
  });
});
