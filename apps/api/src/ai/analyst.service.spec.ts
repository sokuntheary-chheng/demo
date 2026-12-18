import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import type { ConfigService } from '@nestjs/config';
import { sampleAnalyses, ID_A, ID_B, ID_C } from '../testing/analysis.fixture.js';
import { AnalystService } from './analyst.service.js';
import type { AnalystProvider } from './rule-based.provider.js';

const { a, b, c } = sampleAnalyses();
const store = [a, b, c].map((result) => ({ result, candidateLocationId: 'c', projectId: 'p', userId: 'u', businessProfileId: 'b' }));

function build(env: Record<string, string> = {}) {
  const workspace = { findMany: jest.fn(async (ids: string[]) => store.filter((s) => ids.includes(s.result.id))) };
  const config = { get: (k: string) => env[k] } as unknown as ConfigService;
  return new AnalystService(workspace as never, {} as never, config);
}

describe('AnalystService.explain', () => {
  let service: AnalystService;
  beforeEach(() => {
    service = build();
  });

  it('answers with the rule-based analyst by default and cites fields', async () => {
    const r = await service.explain({ analysisIds: [ID_A, ID_B], question: 'Why is Site A better than Site B?' });
    expect(r).toMatchObject({ provider: 'rules', intent: 'compare', fallback: null });
    expect(r.answer).toMatch(/Site A is 38 points ahead of Site B/);
    expect(r.citedFields.length).toBeGreaterThan(0);
    expect(r.caveats.length).toBeGreaterThan(0);
  });

  it('validates the request', async () => {
    await expect(service.explain({ analysisIds: [], question: 'x' })).rejects.toMatchObject({ status: 422 });
    await expect(service.explain({ analysisIds: [ID_A, ID_A], question: 'x' })).rejects.toMatchObject({ status: 422 });
    await expect(service.explain({ analysisIds: ['nope'], question: 'x' })).rejects.toMatchObject({ status: 422 });
    await expect(service.explain({ analysisIds: [ID_A], question: '   ' })).rejects.toMatchObject({ status: 422 });
    await expect(service.explain({ analysisIds: [ID_A], question: 'x'.repeat(501) })).rejects.toMatchObject({ status: 422 });
  });

  it('returns 404 for unknown analyses and 422 for mixed business types', async () => {
    await expect(service.explain({ analysisIds: [ID_A, '99999999-9999-4999-8999-999999999999'], question: 'compare' })).rejects.toMatchObject({ status: 404 });
    store[1] = { ...store[1], result: { ...b, businessType: { id: 'bakery', name: 'Bakery', isTuned: true } } };
    await expect(service.explain({ analysisIds: [ID_A, ID_B], question: 'compare' })).rejects.toMatchObject({ status: 422 });
    store[1] = { ...store[1], result: b };
  });

  it('uses the LLM answer when it is grounded', async () => {
    const llm: AnalystProvider = { explain: async () => ({ answer: `Site A scores ${a.total}/100.`, citedFields: ['sites.0.total'], caveats: [] }) };
    service.useLlm(llm);
    const r = await service.explain({ analysisIds: [ID_A, ID_B], question: 'Why is Site A better than Site B?' });
    expect(r).toMatchObject({ provider: 'llm', fallback: null });
  });

  it('falls back to the rule-based answer when the LLM invents a number, and says why', async () => {
    const llm: AnalystProvider = {
      explain: async () => {
        throw new Error('The answer contains numbers that are not in the data: 97');
      },
    };
    service.useLlm(llm);
    const r = await service.explain({ analysisIds: [ID_A, ID_B], question: 'Why is Site A better than Site B?' });
    expect(r.provider).toBe('rules');
    expect(r.fallback).toEqual({ from: 'llm', reason: expect.stringContaining('not in the data') });
    expect(r.answer).toMatch(/Site A is 38 points ahead/);
  });

  it('does not call the LLM for help or unsupported questions', async () => {
    const explain = jest.fn(async () => ({ answer: 'x', citedFields: [], caveats: [] }));
    service.useLlm({ explain });
    await service.explain({ analysisIds: [ID_A], question: 'How much rent can I afford?' });
    await service.explain({ analysisIds: [ID_C], question: 'help' });
    expect(explain).not.toHaveBeenCalled();
  });

  it('ignores AI_PROVIDER=llm when the endpoint is not configured', async () => {
    const misconfigured = build({ AI_PROVIDER: 'llm' });
    expect((await misconfigured.explain({ analysisIds: [ID_A], question: 'Why does Site A score that way?' })).provider).toBe('rules');
  });
});
