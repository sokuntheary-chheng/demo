import { describe, expect, it } from '@jest/globals';
import { recommend, recommendationKind } from './recommendations.js';
const signal = (over = {}) => ({
    level: 'under_represented',
    places: 3,
    per10k: 1.4,
    cityPer10k: 6.1,
    expectedPlaces: 13.2,
    gap: 10.2,
    ratio: 0.23,
    note: 'note',
    ...over,
});
const input = (over = {}) => ({
    type: { id: 'specialty-cafe', name: 'Specialty Café', isTuned: true },
    signal: signal(),
    coverage: 'High',
    population: 21000,
    places: 40,
    roadKm: 12.34,
    ...over,
});
describe('recommendationKind', () => {
    it('writes café, restaurant and mart text for their types and neutral text for the rest', () => {
        expect(recommendationKind('specialty-cafe')).toBe('cafe');
        expect(recommendationKind('restaurant')).toBe('restaurant');
        expect(recommendationKind('convenience')).toBe('mart');
        for (const id of ['pharmacy', 'hotel', 'general', 'anything'])
            expect(recommendationKind(id)).toBe('general');
    });
});
describe('recommend', () => {
    it('says worth a look where fewer places are mapped than the citywide rate, and calls it a signal not proof', () => {
        const r = recommend(input());
        expect(r.level).toBe('worth_a_look');
        expect(r.kind).toBe('cafe');
        expect(r.headline).toMatch(/fewer cafés are mapped/);
        expect(r.headline).toMatch(/not proof of unmet demand/);
        expect(r.confidence).toBe('high');
        expect(r.preview).toBe(false);
    });
    it('says likely crowded where more are mapped, and nothing stands out where close to the rate', () => {
        expect(recommend(input({ signal: signal({ level: 'over_represented' }) })).level).toBe('crowded');
        expect(recommend(input({ signal: signal({ level: 'in_line' }) })).level).toBe('in_line');
    });
    it('gives no verdict, with low confidence, where coverage is Low or the data cannot support one', () => {
        for (const level of ['insufficient_coverage', 'insufficient_population', 'no_reference']) {
            const r = recommend(input({ signal: signal({ level, note: 'Because of the data.' }) }));
            expect(r.level).toBe('no_verdict');
            expect(r.confidence).toBe('low');
            expect(r.headline).toContain('Because of the data.');
        }
        expect(recommend(input({ signal: null })).level).toBe('no_verdict');
    });
    it('lowers confidence for Medium coverage and caps a preview type at medium', () => {
        expect(recommend(input({ coverage: 'Medium' })).confidence).toBe('medium');
        expect(recommend(input({ coverage: 'Low' })).confidence).toBe('low');
        const restaurant = recommend(input({ type: { id: 'restaurant', name: 'Restaurant', isTuned: false } }));
        expect(restaurant.preview).toBe(true);
        expect(restaurant.confidence).toBe('medium');
        expect(restaurant.headline).toMatch(/preview/);
    });
    it('names mart competitors as convenience stores and supermarkets, in line with the validated mapping', () => {
        const r = recommend(input({ type: { id: 'convenience', name: 'Convenience Store', isTuned: false } }));
        expect(r.kind).toBe('mart');
        expect(r.headline).toMatch(/convenience stores and supermarkets/);
    });
    it('always lists what the owner must verify, and never claims demand, sales or that a place is open', () => {
        for (const id of ['specialty-cafe', 'restaurant', 'convenience', 'hotel']) {
            const r = recommend(input({ type: { id, name: id, isTuned: id === 'specialty-cafe' } }));
            expect(r.verify.length).toBeGreaterThanOrEqual(3);
            expect(r.verify.join(' ')).toMatch(/rent/i);
            expect(r.headline).not.toMatch(/guarantee|will succeed|profit|is open/i);
        }
    });
    it('cites only stored fields: every number in the evidence comes from the input', () => {
        const r = recommend(input());
        const byField = Object.fromEntries(r.evidence.map((e) => [e.field, e.value]));
        expect(byField).toMatchObject({
            population: 21000,
            dataCoverage: 'High',
            'signal.places': 3,
            'signal.expectedPlaces': 13.2,
            'signal.per10k': 1.4,
            'signal.cityPer10k': 6.1,
            roadKm: 12.3,
        });
    });
});
//# sourceMappingURL=recommendations.spec.js.map