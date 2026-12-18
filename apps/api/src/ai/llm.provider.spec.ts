import { describe, expect, it, jest } from '@jest/globals';
import { sampleAnalyses } from '../testing/analysis.fixture.js';
import { buildFacts } from './facts.js';
import { classify } from './intent.js';
import { LlmProvider, verifyGrounding, GroundingError } from './llm.provider.js';

const { a, b } = sampleAnalyses();
const facts = buildFacts([a, b]);
const input = { facts, question: 'Why is Site A better than Site B?', intent: classify('Why is Site A better than Site B?', 2) };
const config = { baseUrl: 'http://llm.local/v1/', model: 'test-model', timeoutMs: 200 };

function replying(content: unknown, ok = true): typeof fetch {
  return (async () =>
    ({ ok, status: ok ? 200 : 500, json: async () => ({ choices: [{ message: { content: typeof content === 'string' ? content : JSON.stringify(content) } }] }) }) as Response) as typeof fetch;
}

const good = { answer: `Site A scores ${a.total}/100 and Site B ${b.total}/100.`, citedFields: ['sites.0.total', 'sites.1.total'], caveats: ['Suitability only.'] };

describe('LlmProvider', () => {
  it('returns a grounded structured answer', async () => {
    expect(await new LlmProvider(config, replying(good)).explain(input)).toEqual(good);
  });

  it('accepts JSON wrapped in a code fence', async () => {
    const fenced = '```json\n' + JSON.stringify(good) + '\n```';
    expect((await new LlmProvider(config, replying(fenced)).explain(input)).answer).toBe(good.answer);
  });

  it('rejects an answer that invents a number', async () => {
    const invented = { ...good, answer: 'Site A scores 97/100 and Site B 12/100.' };
    await expect(new LlmProvider(config, replying(invented)).explain(input)).rejects.toThrow(GroundingError);
  });

  it('rejects an answer that cites a field that does not exist', async () => {
    const bad = { ...good, citedFields: ['sites.0.profit'] };
    await expect(new LlmProvider(config, replying(bad)).explain(input)).rejects.toThrow(/do not exist/);
  });

  it('rejects an outcome promise', async () => {
    const promise = { ...good, answer: `Site A scores ${a.total}/100 and will succeed, guaranteed.` };
    await expect(new LlmProvider(config, replying(promise)).explain(input)).rejects.toThrow(/outcome promise/);
  });

  it('rejects malformed output and HTTP errors', async () => {
    await expect(new LlmProvider(config, replying('not json')).explain(input)).rejects.toThrow();
    await expect(new LlmProvider(config, replying({ answer: 'x' })).explain(input)).rejects.toThrow();
    await expect(new LlmProvider(config, replying(good, false)).explain(input)).rejects.toThrow(/500/);
  });

  it('times out instead of hanging', async () => {
    const slow = ((_url: unknown, init: RequestInit) =>
      new Promise((_resolve, reject) => init.signal?.addEventListener('abort', () => reject(new Error('aborted'))))) as unknown as typeof fetch;
    await expect(new LlmProvider({ ...config, timeoutMs: 20 }, slow).explain(input)).rejects.toThrow('aborted');
  });

  it('sends only the question and the facts, with the key as a bearer token', async () => {
    const spy = jest.fn(replying(good));
    await new LlmProvider({ ...config, apiKey: 'k-123' }, spy as unknown as typeof fetch).explain(input);
    const [url, init] = spy.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('http://llm.local/v1/chat/completions');
    expect((init.headers as Record<string, string>).authorization).toBe('Bearer k-123');
    const body = JSON.parse(init.body as string);
    expect(Object.keys(JSON.parse(body.messages[1].content)).sort()).toEqual(['facts', 'question']);
  });
});

describe('verifyGrounding', () => {
  it('lets a number through when it is rounded from a fact', () => {
    expect(() => verifyGrounding({ answer: `${a.total} out of 100`, citedFields: [], caveats: [] }, facts)).not.toThrow();
  });
});
