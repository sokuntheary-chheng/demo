import { describe, expect, it } from '@jest/globals';
import { sampleResidentWeighted } from './sampling.js';
const cell = (lat, lng, residents) => ({ lat, lng, residents });
describe('sampleResidentWeighted', () => {
    it('returns nothing for empty input or a non-positive request', () => {
        expect(sampleResidentWeighted([], 10)).toEqual([]);
        expect(sampleResidentWeighted([cell(1, 1, 10)], 0)).toEqual([]);
        expect(sampleResidentWeighted([cell(1, 1, 0)], 5)).toEqual([]);
    });
    it('gives each point the same share of residents: a crowded cell is sampled more often', () => {
        const cells = [cell(1, 1, 10), cell(2, 1, 90)];
        const points = sampleResidentWeighted(cells, 10);
        expect(points).toHaveLength(10);
        expect(points.filter((p) => p.lat === 1)).toHaveLength(1);
        expect(points.filter((p) => p.lat === 2)).toHaveLength(9);
    });
    it('is deterministic and never returns more than requested', () => {
        const cells = Array.from({ length: 50 }, (_, i) => cell(i, 0, 7 + (i % 5)));
        const a = sampleResidentWeighted(cells, 20);
        expect(a).toEqual(sampleResidentWeighted(cells, 20));
        expect(a).toHaveLength(20);
    });
    it('can return fewer points than cells when asked for fewer', () => {
        expect(sampleResidentWeighted(Array.from({ length: 30 }, (_, i) => cell(i, 0, 10)), 3)).toHaveLength(3);
    });
});
//# sourceMappingURL=sampling.spec.js.map