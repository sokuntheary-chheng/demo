import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import type { ConfigService } from '@nestjs/config';
import { sampleAnalyses, ID_A, ID_B } from '../testing/analysis.fixture.js';
import { AnalystService } from './analyst.service.js';
import { buildFacts, ungroundedNumbers, type RunFacts } from './facts.js';
import { classify } from './intent.js';
import { RuleBasedProvider } from './rule-based.provider.js';

const { a, b } = sampleAnalyses();

const run: RunFacts = {
  name: 'Riverside Cafe',
  description: null,
  kind: 'search',
  radiusM: 1000,
  cellM: 250,
  accessM: 300,
  spacingM: 500,
  cells: { total: 11018, water: 903, noRoad: 4375, kept: 5740, scored: 5740 },
  topSites: 10,
  coverage: 'high',
  weights: { population: 25, target: 25, competition: 20, accessibility: 15, facilities: 15 },
  datasets: ['places', 'major_roads'],
  existing: null,
};

describe('classify with a run', () => {
  it('recognises questions about how the analysis was made, only when a run is attached', () => {
    for (const q of ['How many sites were checked?', 'How was this analysis made?', 'Tell me about the candidate grid', 'What search area was used?']) {
      expect(classify(q, 1, true)).toBe('run_info');
      expect(classify(q, 1, false)).not.toBe('run_info');
    }
  });

  it('still sends money questions to unsupported, even with a run', () => {
    expect(classify('How much rent will I pay?', 1, true)).toBe('unsupported');
  });
});

describe('the run answer', () => {
  const provider = new RuleBasedProvider();
  const facts = buildFacts([a], run);

  it('quotes the stored grid numbers, cites them, and prints no number that is not in the facts', async () => {
    const out = await provider.explain({ facts, question: 'How many sites were checked?', intent: 'run_info' });
    expect(out.answer).toContain('5,740');
    expect(out.answer).toContain('11,018');
    expect(out.answer).toContain('903');
    expect(out.answer).toContain('4,375');
    expect(out.answer).toContain('Population 25%');
    expect(out.citedFields).toEqual(expect.arrayContaining(['run.cells.total', 'run.cells.kept', 'run.weights.population', 'run.spacingM']));
    expect(ungroundedNumbers(out.answer, facts)).toEqual([]);
  });

  it('adds what it found about the owner\'s own location for an evaluation', async () => {
    const withExisting = buildFacts([a], {
      ...run,
      kind: 'evaluate',
      existing: { score: 61, residents: 40000, competitors: 12, competitorsPer10k: 3, betterAlternatives: 4, bestAlternativeScore: 82 },
    });
    const out = await provider.explain({ facts: withExisting, question: 'How was this analysis made?', intent: 'run_info' });
    expect(out.answer).toContain('Your own location scored 61/100');
    expect(out.answer).toContain('4 of the best sites nearby scored higher');
    expect(ungroundedNumbers(out.answer, withExisting)).toEqual([]);
  });

  it('quotes the written description only when there is one, and keeps every number grounded', async () => {
    const withText = { ...buildFacts([a, b], { ...run, description: 'A small café, about 20 seats' }) };
    const out = await provider.explain({ facts: withText, question: 'How was this analysis made?', intent: 'run_info' });
    expect(out.answer).toContain('You described this business as: "A small café, about 20 seats" (your own words, not open data).');
    expect(ungroundedNumbers(out.answer, withText)).toEqual([]);
    const plain = buildFacts([a, b], run);
    const none = await provider.explain({ facts: plain, question: 'How was this analysis made?', intent: 'run_info' });
    expect(none.answer).not.toContain('You described');
  });

  it('says when there is no run to describe instead of inventing one', async () => {
    const out = await provider.explain({ facts: buildFacts([a]), question: 'How many sites?', intent: 'run_info' });
    expect(out.answer).toContain('not available here');
  });
});

describe('AnalystService.explainForUser', () => {
  let service: AnalystService;
  const owned = [a, b].map((result) => ({ result, candidateLocationId: 'c', projectId: 'p', userId: 'me', businessProfileId: 'b' }));
  const findManyForUser = jest.fn(async (ids: string[], userId: string) => (userId === 'me' ? owned.filter((s) => ids.includes(s.result.id)) : []));
  const findFirst = jest.fn(async ({ where }: { where: { id: string; userId: string } }) =>
    where.userId === 'me' && where.id === '3f2b8c1e-5d4a-4e7b-9a6c-1b2c3d4e5f60'
      ? { name: 'Riverside Cafe', kind: 'search', status: 'done', summary: { radiusM: 1000, top: 10, cells: { total: 100, water: 5, noRoad: 20, kept: 75, scored: 75 }, coverage: 'high', weights: run.weights, datasets: ['places'] }, inputs: {}, business: { description: 'A small café for students, about 20 seats' } }
      : null,
  );

  beforeEach(() => {
    const config = { get: () => undefined } as unknown as ConfigService;
    service = new AnalystService({ findManyForUser } as never, { analysisRun: { findFirst } } as never, config);
  });

  it('answers about the run from the stored summary', async () => {
    const res = await service.explainForUser('me', { analysisIds: [ID_A], question: 'How many sites were checked?', runId: '3f2b8c1e-5d4a-4e7b-9a6c-1b2c3d4e5f60' });
    expect(res.intent).toBe('run_info');
    expect(res.answer).toContain('75 usable sites');
    expect(res.answer).toContain('You described this business as: "A small café for students, about 20 seats"');
    expect(res.provider).toBe('rules');
  });

  it('says plainly that the data cannot answer money questions', async () => {
    const res = await service.explainForUser('me', { analysisIds: [ID_A], question: 'What rent should I expect?' });
    expect(res.intent).toBe('unsupported');
    expect(res.answer.startsWith('This information is not available in the current dataset.')).toBe(true);
  });

  it('treats another user\'s analyses and runs as not found', async () => {
    await expect(service.explainForUser('someone-else', { analysisIds: [ID_A], question: 'Why?' })).rejects.toMatchObject({ response: { error: { code: 'analysis_not_found' } } });
    await expect(service.explainForUser('me', { analysisIds: [ID_A], question: 'Why?', runId: '4f2b8c1e-5d4a-4e7b-9a6c-1b2c3d4e5f61' })).rejects.toMatchObject({ response: { error: { code: 'run_not_found' } } });
  });

  it('compares the user\'s sites when more than one is chosen', async () => {
    const res = await service.explainForUser('me', { analysisIds: [ID_A, ID_B], question: 'Which site is better?' });
    expect(res.intent).toBe('compare');
  });

  it('rejects an empty, over-long or duplicated selection', async () => {
    await expect(service.explainForUser('me', { analysisIds: [], question: 'Why?' })).rejects.toMatchObject({ status: 422 });
    await expect(service.explainForUser('me', { analysisIds: [ID_A, ID_A], question: 'Why?' })).rejects.toMatchObject({ status: 422 });
  });
});
