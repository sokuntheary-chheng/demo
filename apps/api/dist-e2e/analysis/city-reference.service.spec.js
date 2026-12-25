import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { MODEL_VERSION, SUPPORTED_RADII_M } from '@where2open/scoring';
import { CityReferenceService, referenceKey, SAMPLE_SIZE } from './city-reference.service.js';
function fakeStore() {
    const rows = new Map();
    return {
        rows,
        client: {
            cityReference: {
                findUnique: async ({ where }) => rows.get(where.key) ?? null,
                upsert: async ({ create }) => {
                    rows.set(create.key, create);
                    return create;
                },
            },
        },
    };
}
const CELLS = Array.from({ length: 30 }, (_, i) => ({ lat: 11.5 + i * 0.001, lng: 104.9, residents: 10 + i }));
function build(store = fakeStore()) {
    const countsAround = jest.fn(async (_v, points, radius) => points.map((_, i) => (i % 7) * (radius / 100)));
    const lengthsAround = jest.fn(async (_v, points, radius) => points.map((_, i) => (i % 5) * radius));
    const residentsAround = jest.fn(async (_v, points, radius) => points.map((_, i) => (i + 1) * radius));
    const service = new CityReferenceService(store.client, { countsAround }, { inhabitedCells: async () => CELLS, residentsAround }, { lengthsAround });
    return { service, store, countsAround, lengthsAround, residentsAround };
}
async function buildAll(service) {
    for (const radius of SUPPORTED_RADII_M) {
        await service.placeCounts('places-v1', 'pop-v1', ['cafe'], radius);
        await service.roadLength('roads-v1', 'pop-v1', radius);
        await service.residents('pop-v1', radius);
    }
}
describe('CityReferenceService', () => {
    let ctx;
    beforeEach(() => {
        ctx = build();
    });
    it('creates a stored reference for every metric at every supported radius', async () => {
        await buildAll(ctx.service);
        const stored = [...ctx.store.rows.values()];
        expect(stored).toHaveLength(SUPPORTED_RADII_M.length * 3);
        for (const radius of SUPPORTED_RADII_M) {
            expect(stored.filter((r) => r.radiusM === radius).map((r) => r.metric).sort()).toEqual(['places', 'population', 'roadLength']);
        }
    });
    it('never reuses another radius: every radius gets its own key and its own computation', async () => {
        await buildAll(ctx.service);
        const keys = [...ctx.store.rows.keys()];
        expect(new Set(keys).size).toBe(keys.length);
        expect(ctx.countsAround.mock.calls.map((c) => c[2]).sort((a, b) => a - b)).toEqual([...SUPPORTED_RADII_M]);
        expect(ctx.residentsAround.mock.calls.map((c) => c[2]).sort((a, b) => a - b)).toEqual([...SUPPORTED_RADII_M]);
        const at300 = ctx.store.rows.get(keys.find((k) => k.includes('|population|') && k.includes('|300|')));
        const at3000 = ctx.store.rows.get(keys.find((k) => k.includes('|population|') && k.includes('|3000|')));
        expect(at3000.p50).toBeGreaterThan(at300.p50 * 5);
    });
    it('versions each reference with the model and dataset versions', () => {
        const key = referenceKey({ metric: 'places', subcategories: ['cafe', 'bakery'], radiusM: 500, datasetVersions: { places: 'P', population: 'W' } });
        expect(key).toBe(`${MODEL_VERSION}|places|bakery,cafe|500|places=P|population=W|roads=-`);
        const other = referenceKey({ metric: 'places', subcategories: ['bakery', 'cafe'], radiusM: 500, datasetVersions: { places: 'P2', population: 'W' } });
        expect(other).not.toBe(key);
    });
    it('computes once, then serves from memory', async () => {
        await ctx.service.residents('pop-v1', 1000);
        await ctx.service.residents('pop-v1', 1000);
        expect(ctx.residentsAround).toHaveBeenCalledTimes(1);
    });
    it('loads a stored reference in a new process without recomputing', async () => {
        await ctx.service.residents('pop-v1', 2000);
        const second = build(ctx.store);
        const ref = await second.service.residents('pop-v1', 2000);
        expect(second.residentsAround).not.toHaveBeenCalled();
        expect(ref?.n).toBe(SAMPLE_SIZE);
    });
    it('recomputes when the dataset version changes', async () => {
        await ctx.service.residents('pop-v1', 1000);
        await ctx.service.residents('pop-v2', 1000);
        expect(ctx.residentsAround).toHaveBeenCalledTimes(2);
        expect(ctx.store.rows.size).toBe(2);
    });
    it('stores nothing when there is no data to build a reference from', async () => {
        const empty = build();
        empty.residentsAround.mockResolvedValue([]);
        expect(await empty.service.residents('pop-v1', 100)).toBeNull();
        expect(empty.store.rows.size).toBe(0);
    });
});
//# sourceMappingURL=city-reference.service.spec.js.map