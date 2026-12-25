import { describe, expect, it } from '@jest/globals';
import { classify } from './coverage.rules.js';
const now = new Date('2026-12-12T00:00:00Z');
const fresh = new Date('2026-11-24T00:00:00Z');
const meta = {
    places: { retrievedAt: fresh, licence: 'ODbL 1.0' },
    roads: { retrievedAt: fresh, licence: 'ODbL 1.0' },
    population: { retrievedAt: fresh, licence: 'CC BY 4.0' },
    water: { retrievedAt: fresh, licence: 'ODbL 1.0' },
};
const good = { places: 400, roadsKm: 60, population: 90000, waterBodies: 3, competitors: null };
describe('classify', () => {
    it('is high when every dataset is present, fresh and dense enough', () => {
        const r = classify(good, meta, now);
        expect(r.level).toBe('high');
        expect(r.missing).toEqual([]);
        expect(r.datasets.map((d) => d.key)).toEqual(['places', 'roads', 'population', 'water']);
    });
    it('is low when places, roads or population are missing', () => {
        for (const key of ['places', 'roadsKm', 'population']) {
            const r = classify({ ...good, [key]: 0 }, meta, now);
            expect(r.level).toBe('low');
            expect(r.missing).toHaveLength(1);
        }
    });
    it('is low with two thin datasets and medium with one', () => {
        expect(classify({ ...good, places: 5, roadsKm: 1 }, meta, now).level).toBe('low');
        expect(classify({ ...good, places: 5 }, meta, now).level).toBe('medium');
    });
    it('is medium when the water layer is not loaded, and lists it as missing', () => {
        const r = classify({ ...good, waterBodies: null }, meta, now);
        expect(r.level).toBe('medium');
        expect(r.missing).toEqual(['water']);
    });
    it('treats a loaded water layer with nothing in the area as fine', () => {
        expect(classify({ ...good, waterBodies: 0 }, meta, now).level).toBe('high');
    });
    it('adds competitors only when a business type is chosen, and a lack of them lowers the level', () => {
        expect(classify({ ...good, competitors: 20 }, meta, now).datasets.at(-1)?.key).toBe('competitors');
        const none = classify({ ...good, competitors: 0 }, meta, now);
        expect(none.missing).toEqual(['competitors']);
        expect(none.level).toBe('medium');
    });
    it('flags data older than a year and always notes that only major roads are known', () => {
        const old = { ...meta, places: { retrievedAt: new Date('2025-01-01T00:00:00Z'), licence: 'ODbL 1.0' } };
        const r = classify(good, old, now);
        expect(r.notes).toEqual(['stale', 'major_roads_only']);
        expect(r.level).toBe('medium');
        expect(classify(good, meta, now).notes).toEqual(['major_roads_only']);
    });
});
//# sourceMappingURL=coverage.rules.spec.js.map