var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { Injectable } from '@nestjs/common';
import { AreasService } from '../areas/areas.service.js';
import { ApiError } from '../common/api-error.js';
import { parseOrThrow } from '../common/zod.js';
import { DatasetRepository } from '../spatial/dataset.repository.js';
import { DATASET } from '../spatial/datasets.js';
import { RoadRepository } from '../spatial/road.repository.js';
import { analysisIdSchema } from './analysis.schemas.js';
import { ROAD_SEARCH_M } from './evidence.service.js';
import { GuestWorkspaceService } from './guest-workspace.service.js';
const NO_ROAD = { distanceM: null, roadClass: null, name: null };
function roadFact(road) {
    return road ? { distanceM: Math.round(road.distanceM), roadClass: road.roadType, name: road.name } : { ...NO_ROAD };
}
let InsightService = class InsightService {
    workspace;
    datasets;
    roads;
    areas;
    constructor(workspace, datasets, roads, areas) {
        this.workspace = workspace;
        this.datasets = datasets;
        this.roads = roads;
        this.areas = areas;
    }
    async insight(id, userId) {
        const parsed = parseOrThrow(analysisIdSchema, id);
        const result = (await this.workspace.find(parsed)) ?? (await this.workspace.findForUser(parsed, userId));
        if (!result)
            throw new ApiError(404, 'analysis_not_found', 'No analysis with that id.');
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
};
InsightService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [GuestWorkspaceService,
        DatasetRepository,
        RoadRepository,
        AreasService])
], InsightService);
export { InsightService };
//# sourceMappingURL=insight.service.js.map