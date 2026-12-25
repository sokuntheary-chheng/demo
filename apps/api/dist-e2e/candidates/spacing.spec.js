import { describe, expect, it } from '@jest/globals';
import { distanceM, selectSpaced } from './spacing.js';
const at = (lng, lat, score) => ({ lng, lat, score });
describe('distanceM', () => {
    it('is about 111 km per degree of latitude and zero for the same point', () => {
        expect(distanceM(at(104.9, 11.5, 0), at(104.9, 12.5, 0))).toBeGreaterThan(110_900);
        expect(distanceM(at(104.9, 11.5, 0), at(104.9, 12.5, 0))).toBeLessThan(111_500);
        expect(distanceM(at(104.9, 11.5, 0), at(104.9, 11.5, 0))).toBe(0);
    });
});
describe('selectSpaced', () => {
    it('keeps the best of a cluster and skips its neighbours', () => {
        const items = [at(104.9, 11.5, 90), at(104.9005, 11.5, 85), at(104.95, 11.5, 70)];
        const picked = selectSpaced(items, 3, 500);
        expect(picked.map((p) => p.score)).toEqual([90, 70]);
    });
    it('stops at the requested count and does not change the input', () => {
        const items = Array.from({ length: 20 }, (_, i) => at(104.8 + i * 0.01, 11.5, i));
        const copy = [...items];
        const picked = selectSpaced(items, 10, 500);
        expect(picked).toHaveLength(10);
        expect(picked[0].score).toBe(19);
        expect(items).toEqual(copy);
    });
    it('returns fewer than asked when the spacing rule leaves too few', () => {
        const items = [at(104.9, 11.5, 3), at(104.9001, 11.5, 2), at(104.9002, 11.5, 1)];
        expect(selectSpaced(items, 10, 500)).toHaveLength(1);
    });
});
//# sourceMappingURL=spacing.spec.js.map