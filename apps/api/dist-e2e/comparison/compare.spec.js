import { describe, expect, it } from '@jest/globals';
import { analysisFrom, evidence, ID_A, ID_B, ID_C, sampleAnalyses } from '../testing/analysis.fixture.js';
import { checkCompatible, compareAnalyses } from './compare.js';
describe('compareAnalyses', () => {
    it('ranks by total, best first, and labels sites by input order', () => {
        const { a, b } = sampleAnalyses();
        const r = compareAnalyses([b, a]);
        expect(r.items.map((i) => [i.rank, i.analysisId, i.label])).toEqual([[1, ID_A, 'Site B'], [2, ID_B, 'Site A']]);
        expect(r.leaderAnalysisId).toBe(ID_A);
        expect(r.gapToSecond).toBe(a.total - b.total);
        expect(r.items[1].gapToLeader).toBe(r.gapToSecond);
    });
    it('reports per-factor gaps to the leader and the spread between best and worst', () => {
        const { a, b } = sampleAnalyses();
        const r = compareAnalyses([a, b]);
        const trailing = r.items[1];
        expect(trailing.factors.population.gapToLeader).toBe(a.factors.population.score - b.factors.population.score);
        expect(r.items[0].factors.population.gapToLeader).toBe(0);
        expect(r.factorSpread.population).toMatchObject({ bestAnalysisId: ID_A, worstAnalysisId: ID_B });
        expect(r.factorSpread.population.spread).toBe(trailing.factors.population.gapToLeader);
    });
    it('never fills a missing factor with 0 and warns that totals rest on different evidence', () => {
        const { a, c } = sampleAnalyses();
        const r = compareAnalyses([a, c]);
        const site = r.items.find((i) => i.analysisId === ID_C);
        expect(site.factors.population).toEqual({ score: null, status: 'missing', gapToLeader: null });
        expect(site.missingFactors).toEqual(['population']);
        expect(r.factorSpread.population).toEqual({ bestAnalysisId: null, worstAnalysisId: null, spread: null });
        expect(r.notes.map((n) => n.code)).toContain('different_missing_factors');
    });
    it('calls out a close call and mixed radii', () => {
        const base = evidence();
        const x = analysisFrom(ID_A, base);
        const y = analysisFrom(ID_B, evidence({ population: 51000 }));
        const wide = analysisFrom(ID_C, { ...base, radius: 500 });
        expect(compareAnalyses([x, y]).notes.map((n) => n.code)).toContain('close_call');
        expect(compareAnalyses([x, wide]).notes.map((n) => n.code)).toContain('mixed_radius');
    });
    it('always ends with the suitability-only note', () => {
        const { a, b } = sampleAnalyses();
        expect(compareAnalyses([a, b]).notes.at(-1)?.code).toBe('suitability_only');
    });
    it('puts a site with no total last and leaves the leader empty when nobody has one', () => {
        const none = analysisFrom(ID_C, evidence({ population: null, target: { configured: false, count: null, citywideTotal: null, reference: null }, competition: { configured: false, count: null, citywideTotal: null, reference: null }, accessibility: { road: null, roadLengthM: null, roadLengthReference: null, busCount: null, busReference: null }, facilities: { configured: false, count: null, citywideTotal: null, reference: null } }));
        expect(none.total).toBeNull();
        const { a } = sampleAnalyses();
        const r = compareAnalyses([none, a]);
        expect(r.items.map((i) => i.analysisId)).toEqual([ID_A, ID_C]);
        expect(compareAnalyses([none, { ...none, id: ID_B }]).leaderAnalysisId).toBeNull();
    });
});
describe('checkCompatible', () => {
    it('accepts analyses of one business type, model and weights', () => {
        const { a, b } = sampleAnalyses();
        expect(checkCompatible([a, b])).toEqual({ ok: true });
    });
    it('rejects mixed business types, model versions and weights', () => {
        const { a, b } = sampleAnalyses();
        expect(checkCompatible([a, { ...b, businessType: { id: 'bakery', name: 'Bakery', isTuned: true } }])).toMatchObject({ ok: false, code: 'mixed_business_types' });
        expect(checkCompatible([a, { ...b, modelVersion: 'other' }])).toMatchObject({ ok: false, code: 'mixed_model_versions' });
        expect(checkCompatible([a, { ...b, weights: { ...b.weights, population: 30 } }])).toMatchObject({ ok: false, code: 'mixed_weights' });
    });
});
//# sourceMappingURL=compare.spec.js.map