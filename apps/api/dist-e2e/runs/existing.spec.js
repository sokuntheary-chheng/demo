import { describe, expect, it } from '@jest/globals';
import { factorLists, perTenThousand } from './existing.js';
describe('factorLists', () => {
    it('splits strengths from weak points and ignores missing factors and the middle band', () => {
        const r = factorLists({ population: 80, target: 65, competition: 44.9, accessibility: null, facilities: 50 });
        expect(r.strengths).toEqual(['population', 'target']);
        expect(r.weaknesses).toEqual(['competition']);
    });
});
describe('perTenThousand', () => {
    it('rounds to one decimal', () => {
        expect(perTenThousand(40, 66_243)).toBe(6);
        expect(perTenThousand(7, 12_345)).toBe(5.7);
    });
    it('is null without both numbers or without residents', () => {
        expect(perTenThousand(null, 1000)).toBeNull();
        expect(perTenThousand(5, null)).toBeNull();
        expect(perTenThousand(5, 0)).toBeNull();
    });
});
//# sourceMappingURL=existing.spec.js.map