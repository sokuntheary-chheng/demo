import { describe, expect, it } from '@jest/globals';
import { mulberry32, perKhan, randomBaseline, topShare, topWeights } from './stats.js';
const cell = (id, score, cafes, khan = 'A') => ({ id, khan, score, cafes });
describe('topWeights', () => {
    it('takes the best cells first', () => {
        const w = topWeights([cell('a', 10, 0), cell('b', 90, 0), cell('c', 50, 0), cell('d', 70, 0)], 0.5);
        expect(w).toEqual([0, 1, 0, 1]);
    });
    it('splits the room equally among cells tied at the cutoff', () => {
        const w = topWeights([cell('a', 80, 0), cell('b', 50, 0), cell('c', 50, 0), cell('d', 50, 0), cell('e', 10, 0)], 0.4);
        expect(w[0]).toBe(1);
        expect(w[1]).toBeCloseTo(1 / 3, 12);
        expect(w[1]).toBe(w[2]);
        expect(w[4]).toBe(0);
        expect(w.reduce((a, b) => a + b, 0)).toBeCloseTo(2, 12);
    });
    it('gives every cell the same weight when all scores tie, whatever the input order', () => {
        const cells = [cell('a', 1, 0), cell('b', 1, 0), cell('c', 1, 0), cell('d', 1, 0)];
        expect(topWeights(cells, 0.25)).toEqual([0.25, 0.25, 0.25, 0.25]);
        expect(topWeights([...cells].reverse(), 0.25)).toEqual([0.25, 0.25, 0.25, 0.25]);
    });
    it('handles the extremes', () => {
        const cells = [cell('a', 3, 0), cell('b', 2, 0)];
        expect(topWeights(cells, 0)).toEqual([0, 0]);
        expect(topWeights(cells, 1)).toEqual([1, 1]);
        expect(topWeights([], 0.3)).toEqual([]);
    });
});
describe('topShare', () => {
    it('is the share of cafés that sit in the top cells', () => {
        const cells = [cell('a', 90, 6), cell('b', 80, 2), cell('c', 20, 1), cell('d', 10, 1)];
        expect(topShare(cells, 0.5)).toEqual({ cells: 4, cafes: 10, cafesInTop: 8, share: 0.8 });
    });
    it('equals the fraction when the score is unrelated to cafés (all tied)', () => {
        const cells = Array.from({ length: 10 }, (_, i) => cell(String(i), 5, i % 3));
        expect(topShare(cells, 0.3).share).toBeCloseTo(0.3, 12);
    });
    it('returns 0, not NaN, when there are no cafés', () => {
        expect(topShare([cell('a', 1, 0)], 0.3).share).toBe(0);
    });
});
describe('randomBaseline', () => {
    const cells = Array.from({ length: 200 }, (_, i) => cell(String(i), i, i % 5 === 0 ? 3 : 0));
    it('is centred on the nominal fraction and brackets it', () => {
        const b = randomBaseline(cells, 0.3, 4000, 7, 0.3);
        expect(b.mean).toBeGreaterThan(0.28);
        expect(b.mean).toBeLessThan(0.32);
        expect(b.p025).toBeLessThan(0.3);
        expect(b.p975).toBeGreaterThan(0.3);
    });
    it('is repeatable with the same seed and differs with another', () => {
        const a = randomBaseline(cells, 0.3, 500, 11, 0.5);
        expect(randomBaseline(cells, 0.3, 500, 11, 0.5)).toEqual(a);
        expect(randomBaseline(cells, 0.3, 500, 12, 0.5).mean).not.toBe(a.mean);
    });
    it('gives a tiny p-value to a result no random draw reaches', () => {
        const b = randomBaseline(cells, 0.3, 1000, 3, 0.99);
        expect(b.pAtLeastObserved).toBeLessThan(0.01);
    });
    it('mulberry32 stays inside [0, 1)', () => {
        const r = mulberry32(1);
        for (let i = 0; i < 1000; i++) {
            const v = r();
            expect(v).toBeGreaterThanOrEqual(0);
            expect(v).toBeLessThan(1);
        }
    });
});
describe('perKhan', () => {
    it('uses one global cutoff so khans are comparable, and leaves empty khans null', () => {
        const cells = [cell('a', 90, 4, 'X'), cell('b', 80, 0, 'X'), cell('c', 10, 2, 'Y'), cell('d', 5, 0, 'Z'), cell('e', 1, 0, null)];
        const rows = perKhan(cells, 0.4);
        const by = Object.fromEntries(rows.map((r) => [r.khan, r]));
        expect(by.X).toMatchObject({ cells: 2, cafes: 4, cafesInTop: 4, share: 1 });
        expect(by.Y).toMatchObject({ cafes: 2, cafesInTop: 0, share: 0 });
        expect(by.Z.share).toBeNull();
        expect(by['Outside any khan'].cells).toBe(1);
        expect(rows[0].khan).toBe('X');
    });
});
//# sourceMappingURL=stats.spec.js.map