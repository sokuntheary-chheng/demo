import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import type { ConfigService } from '@nestjs/config';
import { FACTOR_KEYS, scorePoint, type CityReference, type CountEvidence, type ScoringInput } from '@where2open/scoring';
import { ApiError } from '../common/api-error.js';
import type { DatasetInfo } from '../spatial/datasets.js';
import { AnalysisService } from './analysis.service.js';

const REF: CityReference = { p10: 0, p50: 2, p75: 8, p90: 18, p98: 40, n: 400 };
const counts = (count: number | null): CountEvidence => ({ configured: true, count, citywideTotal: 1000, reference: REF });
const input = (over: Partial<ScoringInput> = {}): ScoringInput => ({
  radius: 1000,
  typeTuned: true,
  population: 50000,
  target: counts(10),
  competition: counts(10),
  accessibility: { road: { distanceM: 40, classIndex: 2 }, roadLengthM: 3000, roadLengthReference: REF, busCount: 4, busReference: REF },
  facilities: counts(30),
  ...over,
});

const dataset = (name: string): DatasetInfo => ({
  id: `${name}-id`, name, sourceName: 'OpenStreetMap contributors', versionLabel: '2026-11-24', dataMode: 'bundled',
  licenseName: 'ODbL 1.0', retrievedAt: new Date('2026-11-24'), referenceYear: null, limitations: null, rowCount: 1, metadata: {},
});

const WEIGHTS = { population: 25, target: 25, competition: 20, accessibility: 15, facilities: 15 };
const TYPE = {
  id: 'specialty-cafe', name: 'Specialty Café', parentCategory: 'food', competitorCategories: ['cafe'], driverCategories: ['school'],
  customerSegments: [], isTuned: true, modelVersion: 'where2open-5f-v1', weights: WEIGHTS, categoryId: 'c', scoringConfigId: 's',
  factorIds: Object.fromEntries(FACTOR_KEYS.map((k) => [k, `f-${k}`])),
};
const BODY = { lng: 104.9255, lat: 11.5528, radiusM: 1000, businessTypeId: 'specialty-cafe' };

describe('AnalysisService.create', () => {
  const save = jest.fn(async () => undefined);
  let collect: jest.Mock<(...a: unknown[]) => Promise<unknown>>;
  let service: AnalysisService;

  beforeEach(() => {
    save.mockClear();
    collect = jest.fn(async () => ({ input: input(), context: { competitors: [{ name: 'A', subcategory: 'cafe', distanceM: 29.6, lng: 1, lat: 2 }], customerMagnets: [] } }));
    const datasets = new Map(['places', 'population_grid_2020', 'major_roads', 'khan_boundaries'].map((n) => [n, dataset(n)]));
    service = new AnalysisService(
      { resolve: jest.fn(async () => TYPE), listActive: jest.fn(async () => []) } as never,
      { current: jest.fn(async () => datasets) } as never,
      {
        bounds: jest.fn(async () => ({ west: 104.7, south: 11.4, east: 105.1, north: 11.7 })),
        khanAt: jest.fn(async () => ({ code: 'boeng_keng_kang', name: 'Boeng Keng Kang' })),
      } as never,
      { collect } as never,
      {} as never,
      { save, find: jest.fn() } as never,
      { get: jest.fn() } as unknown as ConfigService,
    );
  });

  it('scores with the stored preset weights and returns the package result unchanged', async () => {
    const r = await service.create(BODY);
    const expected = scorePoint(input(), WEIGHTS);
    expect(r.total).toBe(expected.score);
    expect(r.class).toBe('calculated');
    expect(r.modelVersion).toBe('where2open-5f-v1');
    expect(r.weights).toEqual(WEIGHTS);
    expect(r.khan).toEqual({ code: 'boeng_keng_kang', name: 'Boeng Keng Kang' });
    expect(r.context.competitors[0].distanceM).toBe(30);
    expect(r.provenance.map((p) => p.dataset).sort()).toEqual(['khan_boundaries', 'major_roads', 'places', 'population_grid_2020']);
    expect(r.provenance.every((p) => p.class === 'open' && p.licence)).toBe(true);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('returns null and a warning, not 0, when a factor has no data', async () => {
    collect.mockResolvedValue({ input: input({ population: null }), context: { competitors: [], customerMagnets: [] } });
    const r = await service.create(BODY);
    expect(r.factors.population).toMatchObject({ score: null, status: 'missing', effectiveWeight: 0 });
    expect(r.missingFactors).toEqual(['population']);
    expect(r.warnings.map((w) => w.code)).toContain('factor_missing_population');
    expect(r.total).not.toBeNull();
    expect(r.confidence).not.toBe('high');
  });

  it('rejects custom weights from guests', async () => {
    await expect(service.create({ ...BODY, weights: WEIGHTS })).rejects.toMatchObject({ status: 403 });
    expect(save).not.toHaveBeenCalled();
  });

  it('treats null weights as the preset', async () => {
    await expect(service.create({ ...BODY, weights: null })).resolves.toMatchObject({ weights: WEIGHTS });
  });

  it.each([
    ['unsupported radius', { ...BODY, radiusM: 750 }],
    ['text coordinate', { ...BODY, lng: 'x' }],
    ['latitude out of range', { ...BODY, lat: 95 }],
    ['missing business type', { lng: 104.9, lat: 11.5 }],
  ])('rejects %s with a 422', async (_label, body) => {
    await expect(service.create(body)).rejects.toMatchObject({ status: 422 });
  });

  it('rejects points outside the mapped area', async () => {
    const err = await service.create({ ...BODY, lng: 2.35, lat: 48.85 }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).getResponse()).toMatchObject({ error: { code: 'outside_service_area' } });
    expect(collect).not.toHaveBeenCalled();
  });
});
