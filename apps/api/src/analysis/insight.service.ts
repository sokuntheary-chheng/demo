import { Injectable } from '@nestjs/common';
import type { RoadFact, SiteInsightView } from '@where2open/contracts';
import { AreasService } from '../areas/areas.service.js';
import { ApiError } from '../common/api-error.js';
import { parseOrThrow } from '../common/zod.js';
import { DatasetRepository } from '../spatial/dataset.repository.js';
import { DATASET } from '../spatial/datasets.js';
import { RoadRepository, type NearestRoad } from '../spatial/road.repository.js';
import { analysisIdSchema } from './analysis.schemas.js';
import { ROAD_SEARCH_M } from './evidence.service.js';
import { GuestWorkspaceService } from './guest-workspace.service.js';

const NO_ROAD: RoadFact = { distanceM: null, roadClass: null, name: null };

function roadFact(road: NearestRoad | null | undefined): RoadFact {
  return road ? { distanceM: Math.round(road.distanceM), roadClass: road.roadType, name: road.name } : { ...NO_ROAD };
}

/**
 * Facts about one analysed site that are worked out when asked and never stored with the analysis: the nearest major road,
 * the road next to each competitor, and the sangkat the site lies in. They are descriptive context and never change the score.
 */
@Injectable()
export class InsightService {
  constructor(
    private readonly workspace: GuestWorkspaceService,
    private readonly datasets: DatasetRepository,
    private readonly roads: RoadRepository,
    private readonly areas: AreasService,
  ) {}

  async insight(id: string, userId: string): Promise<SiteInsightView> {
    const parsed = parseOrThrow(analysisIdSchema, id);
    const result = (await this.workspace.find(parsed)) ?? (await this.workspace.findForUser(parsed, userId));
    if (!result) throw new ApiError(404, 'analysis_not_found', 'No analysis with that id.');

    const roadsInfo = (await this.datasets.current()).get(DATASET.roads);
    const points = result.context.competitors.map((c) => ({ lng: c.lng, lat: c.lat }));
    const [site, around, area] = await Promise.all([
      roadsInfo ? this.roads.nearest(roadsInfo.id, result.location, ROAD_SEARCH_M) : Promise.resolve(null),
      roadsInfo ? this.roads.nearestAround(roadsInfo.id, points, ROAD_SEARCH_M) : Promise.resolve(points.map(() => null)),
      this.areas.atPoint(result.location, result.businessType.id, result.businessType.name),
    ]);

    return {
      road: { ...roadFact(site), searchRadiusM: ROAD_SEARCH_M },
      competitors: result.context.competitors.map((c, i) => ({
        name: c.name,
        subcategory: c.subcategory,
        distanceM: c.distanceM,
        road: roadFact(around[i]),
      })),
      area,
    };
  }
}
