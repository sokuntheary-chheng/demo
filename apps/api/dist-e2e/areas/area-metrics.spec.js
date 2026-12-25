import { describe, expect, it } from '@jest/globals';
import { MIN_POPULATION, OVER_RATIO, UNDER_RATIO, cityRate, opportunitySignal, per10k, sortAreas } from './area-metrics.js';
describe('per10k', () => {
    it('counts places per 10,000 residents', () => {
        expect(per10k(12, 40_000)).toBeCloseTo(3, 5);
    });
    it('is null when there is no population to divide by', () => {
        expect(per10k(5, 0)).toBeNull();
        expect(per10k(5, null)).toBeNull();
    });
});
describe('cityRate', () => {
    it('pools every area so a small area cannot swing the reference', () => {
        expect(cityRate(300, 2_000_000)).toBeCloseTo(1.5, 5);
    });
    it('is 0 when nobody lives anywhere', () => {
        expect(cityRate(10, 0)).toBe(0);
    });
});
describe('opportunitySignal', () => {
    const base = { places: 2, population: 40_000, coverage: 'High', cityPer10k: 3 };
    it('flags an area with far fewer places than the city rate as under-represented', () => {
        const s = opportunitySignal(base);
        expect(s.level).toBe('under_represented');
        expect(s.per10k).toBeCloseTo(0.5, 5);
        expect(s.expectedPlaces).toBeCloseTo(12, 5);
        expect(s.gap).toBeCloseTo(10, 5);
        expect(s.ratio).toBeCloseTo(0.1667, 3);
    });
    it('says in line when the area is close to the city rate', () => {
        const s = opportunitySignal({ ...base, places: 12 });
        expect(s.level).toBe('in_line');
        expect(s.gap).toBeCloseTo(0, 5);
    });
    it('flags many more places than the city rate as over-represented, with a negative gap', () => {
        const s = opportunitySignal({ ...base, places: 30 });
        expect(s.level).toBe('over_represented');
        expect(s.gap).toBeLessThan(0);
    });
    it('uses the documented thresholds at the edges', () => {
        const expected = (40_000 * 3) / 10_000;
        expect(opportunitySignal({ ...base, places: expected * UNDER_RATIO }).level).toBe('under_represented');
        expect(opportunitySignal({ ...base, places: expected * OVER_RATIO }).level).toBe('over_represented');
        expect(opportunitySignal({ ...base, places: expected * 1.01 }).level).toBe('in_line');
    });
    it('gives no verdict and no gap where OSM coverage is Low', () => {
        const s = opportunitySignal({ ...base, coverage: 'Low' });
        expect(s.level).toBe('insufficient_coverage');
        expect(s.gap).toBeNull();
        expect(s.ratio).toBeNull();
        expect(s.note).toMatch(/coverage/i);
    });
    it('gives no verdict for a very small population', () => {
        const s = opportunitySignal({ ...base, population: MIN_POPULATION - 1 });
        expect(s.level).toBe('insufficient_population');
        expect(s.gap).toBeNull();
    });
    it('gives no verdict when the category does not exist anywhere in the city', () => {
        const s = opportunitySignal({ ...base, places: 0, cityPer10k: 0 });
        expect(s.level).toBe('no_reference');
    });
    it('says a verdict is a signal, not proof of demand, and makes no success claim', () => {
        const verdicts = [opportunitySignal(base), opportunitySignal({ ...base, places: 12 }), opportunitySignal({ ...base, places: 30 })];
        for (const s of verdicts)
            expect(s.note).toMatch(/not proof of unmet demand/i);
        const all = [...verdicts, opportunitySignal({ ...base, coverage: 'Low' })].map((s) => s.note);
        for (const note of all)
            expect(note).not.toMatch(/guaranteed|will succeed|profit|revenue|good opportunity/i);
    });
});
describe('sortAreas', () => {
    const items = [
        { name: 'B', population: 20, gap: null },
        { name: 'A', population: 50, gap: 4 },
        { name: 'C', population: 10, gap: -2 },
    ];
    it('sorts descending and ascending by a number', () => {
        expect(sortAreas(items, 'population', 'desc').map((i) => i.name)).toEqual(['A', 'B', 'C']);
        expect(sortAreas(items, 'population', 'asc').map((i) => i.name)).toEqual(['C', 'B', 'A']);
    });
    it('puts missing values last in both directions', () => {
        expect(sortAreas(items, 'gap', 'desc').map((i) => i.name)).toEqual(['A', 'C', 'B']);
        expect(sortAreas(items, 'gap', 'asc').map((i) => i.name)).toEqual(['C', 'A', 'B']);
    });
    it('sorts names alphabetically and does not change the input', () => {
        const copy = [...items];
        expect(sortAreas(items, 'name', 'asc').map((i) => i.name)).toEqual(['A', 'B', 'C']);
        expect(items).toEqual(copy);
    });
});
//# sourceMappingURL=area-metrics.spec.js.map