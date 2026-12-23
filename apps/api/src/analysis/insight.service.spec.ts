import { describe, expect, it, jest } from '@jest/globals';
import type { SiteAreaView } from '@where2open/contracts';
import { ApiError } from '../common/api-error.js';
import { DATASET, type DatasetInfo } from '../spatial/datasets.js';
import type { NearestRoad } from '../spatial/road.repository.js';
import { InsightService } from './insight.service.js';
import type { AnalysisResult } from './analysis.types.js';

const ID = '11111111-1111-4111-8111-111111111111';

const result = {
  id: ID,
  location: { lng: 104.9255, lat: 11.5528 },
  businessType: { id: 'specialty-cafe', name: 'Specialty cafe', isTuned: true },
  context: {
    competitors: [
      { name: 'Alpha', subcategory: 'cafe', distanceM: 120, lng: 104.926, lat: 11.553 },
      { name: null, subcategory: 'cafe', distanceM: 300, lng: 104.928, lat: 11.555 },
    ],
    customerMagnets: [],
  },
} as unknown as AnalysisResult;

const roadsInfo = { id: 'roads-v1', name: DATASET.roads } as DatasetInfo;
const road = (distanceM: number, roadType: string, name: string | null): NearestRoad => ({ distanceM, classIndex: 2, roadType, name });

const area = { pcode: '120101', name: 'Test' } as unknown as SiteAreaView;

function build(opts: { found?: AnalysisResult | null; datasets?: Map<string, DatasetInfo>; nearest?: NearestRoad | null; around?: Array<NearestRoad | null>; area?: SiteAreaView | null }) {
  const workspace = {
    find: jest.fn(async () => (opts.found === undefined ? result : opts.found)),
    findForUser: jest.fn(async () => null),
  };
  const datasets = { current: jest.fn(async () => opts.datasets ?? new Map([[DATASET.roads, roadsInfo]])) };
  const roads = {
    nearest: jest.fn(async () => (opts.nearest === undefined ? road(42.4, 'primary', 'Preah Sihanouk Blvd') : opts.nearest)),
    nearestAround: jest.fn(async (..._args: unknown[]) => opts.around ?? [road(80.6, 'secondary', null), null]),
  };
  const areas = { atPoint: jest.fn(async (..._args: unknown[]) => (opts.area === undefined ? area : opts.area)) };
  const service = new InsightService(workspace as never, datasets as never, roads as never, areas as never);
  return { service, workspace, roads, areas };
}

describe('InsightService', () => {
  it('gives the nearest road, a road for each competitor and the area, rounding metres', async () => {
    const { service, roads, areas } = build({});
    const view = await service.insight(ID, 'user-1');
    expect(view.road).toEqual({ distanceM: 42, roadClass: 'primary', name: 'Preah Sihanouk Blvd', searchRadiusM: 500 });
    expect(view.competitors).toEqual([
      { name: 'Alpha', subcategory: 'cafe', distanceM: 120, road: { distanceM: 81, roadClass: 'secondary', name: null } },
      { name: null, subcategory: 'cafe', distanceM: 300, road: { distanceM: null, roadClass: null, name: null } },
    ]);
    expect(view.area).toBe(area);
    expect(roads.nearestAround).toHaveBeenCalledWith('roads-v1', [
      { lng: 104.926, lat: 11.553 },
      { lng: 104.928, lat: 11.555 },
    ], 500);
    expect(areas.atPoint).toHaveBeenCalledWith(result.location, 'specialty-cafe', 'Specialty cafe');
  });

  it('says no road when none is within the search radius', async () => {
    const { service } = build({ nearest: null, around: [null, null] });
    const view = await service.insight(ID, 'user-1');
    expect(view.road).toEqual({ distanceM: null, roadClass: null, name: null, searchRadiusM: 500 });
    expect(view.competitors.every((c) => c.road.distanceM === null && c.road.roadClass === null)).toBe(true);
  });

  it('returns no area when the point is outside every sangkat', async () => {
    const { service } = build({ area: null });
    expect((await service.insight(ID, 'user-1')).area).toBeNull();
  });

  it('leaves road facts empty when the roads dataset is not loaded, and does not query roads', async () => {
    const { service, roads } = build({ datasets: new Map() });
    const view = await service.insight(ID, 'user-1');
    expect(view.road.distanceM).toBeNull();
    expect(view.competitors.map((c) => c.road.distanceM)).toEqual([null, null]);
    expect(roads.nearest).not.toHaveBeenCalled();
    expect(roads.nearestAround).not.toHaveBeenCalled();
  });

  it('is 404 for an analysis that does not exist or is not the caller\'s, and 422 for a malformed id', async () => {
    const { service } = build({ found: null });
    await expect(service.insight(ID, 'user-1')).rejects.toMatchObject({ status: 404 });
    await expect(service.insight('not-an-id', 'user-1')).rejects.toBeInstanceOf(ApiError);
  });
});
