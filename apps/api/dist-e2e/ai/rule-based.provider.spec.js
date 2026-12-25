import { describe, expect, it } from '@jest/globals';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { sampleAnalyses } from '../testing/analysis.fixture.js';
import { buildFacts, lookup, ungroundedNumbers } from './facts.js';
import { classify } from './intent.js';
import { RuleBasedProvider } from './rule-based.provider.js';
const provider = new RuleBasedProvider();
const { a, b, c } = sampleAnalyses();
const goldenDir = new URL('./golden/', import.meta.url);
async function ask(question, sites = [a, b]) {
    const facts = buildFacts(sites);
    const intent = classify(question, sites.length);
    const out = await provider.explain({ facts, question, intent });
    return { facts, intent, ...out };
}
function golden(name, text) {
    const file = new URL(`${name}.txt`, goldenDir);
    if (process.env.UPDATE_GOLDEN === '1' || !existsSync(file)) {
        mkdirSync(goldenDir, { recursive: true });
        writeFileSync(file, text + '\n');
    }
    expect(text + '\n').toBe(readFileSync(file, 'utf8').replace(/\r\n/g, '\n'));
}
const QUESTIONS = [
    ['Why does Site A score that way?', [a, b]],
    ['Why does Site B score that way?', [a, b]],
    ['Why is Site A better than Site B?', [a, b]],
    ['Which one should I choose?', [a, b, c]],
    ['Why is competition low?', [b]],
    ['Why is population so low?', [c]],
    ['Who are the competitors?', [a]],
    ['Who are the competitors?', [c]],
    ['What if competition mattered more?', [a, b]],
    ['What if population mattered more?', [c]],
    ['How reliable is this data?', [a, b]],
    ['How much rent can I afford?', [a]],
    ['help', [a]],
    ['', [a]],
];
describe('RuleBasedProvider golden answers', () => {
    it('explains one site', async () => golden('explain-site-a', (await ask('Why does Site A score that way?')).answer));
    it('compares two sites', async () => golden('compare-a-b', (await ask('Why is Site A better than Site B?')).answer));
    it('explains a weak factor', async () => golden('weak-competition-b', (await ask('Why is competition low?', [b])).answer));
    it('lists competitors', async () => golden('competitors-a', (await ask('Who are the competitors?', [a])).answer));
    it('handles a site with a missing factor', async () => golden('explain-missing-population', (await ask('Why does this score that way?', [c])).answer));
    it('refuses what the data cannot answer', async () => golden('unsupported-rent', (await ask('How much rent can I afford?', [a])).answer));
});
describe('RuleBasedProvider grounding', () => {
    it.each(QUESTIONS)('every number in the answer to "%s" exists in the stored facts', async (question, sites) => {
        const r = await ask(question, sites);
        expect(ungroundedNumbers(r.answer, r.facts)).toEqual([]);
    });
    it.each(QUESTIONS)('every cited field for "%s" exists', async (question, sites) => {
        const r = await ask(question, sites);
        for (const path of r.citedFields)
            expect(lookup(r.facts, path)).not.toBeUndefined();
    });
    it.each(QUESTIONS)('never promises an outcome for "%s"', async (question, sites) => {
        const r = await ask(question, sites);
        expect(r.answer).not.toMatch(/\b(guarantee|will succeed|will be profitable|you will (earn|make))\b/i);
        expect(r.caveats.join(' ')).toMatch(/not a prediction of sales, profit or success/);
    });
    it('cites the fields it quotes', async () => {
        const r = await ask('Why does Site A score that way?');
        expect(r.citedFields).toEqual(expect.arrayContaining(['sites.0.total', 'sites.0.factors.population.score', 'sites.0.factors.competition.raw']));
    });
    it('never prints a missing factor as 0', async () => {
        const r = await ask('Why does this score that way?', [c]);
        expect(r.answer).toMatch(/Population\*\*: left out/);
        expect(r.answer).not.toMatch(/Population\*\* 0\/100/);
    });
    it('says which site wins and by how much', async () => {
        const r = await ask('Why is Site A better than Site B?');
        expect(r.answer).toMatch(/Site A is 38 points ahead of Site B/);
    });
    it('flags a close call', async () => {
        const twin = { ...a, id: '44444444-4444-4444-8444-444444444444' };
        const r = await ask('compare these', [a, twin]);
        expect(r.answer).toMatch(/within 0 points/);
    });
});
//# sourceMappingURL=rule-based.provider.spec.js.map