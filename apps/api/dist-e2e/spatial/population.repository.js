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
import { PrismaService } from '../prisma/prisma.service.js';
let PopulationRepository = class PopulationRepository {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async residentsWithin(versionId, at, radiusM) {
        const rows = await this.prisma.$queryRaw `
      WITH buf AS (
        SELECT ST_Buffer(ST_SetSRID(ST_MakePoint(${at.lng}::float8, ${at.lat}::float8), 4326)::geography, ${radiusM}::float8)::geometry AS g
      )
      SELECT COALESCE(SUM(
               CASE WHEN ST_CoveredBy(c.geometry, buf.g) THEN c.population_estimate
                    ELSE c.population_estimate * ST_Area(ST_Intersection(c.geometry, buf.g)) / ST_Area(c.geometry) END
             ), 0)::float8 AS residents
        FROM population_grid_cells c, buf
       WHERE c.dataset_version_id = ${versionId}::uuid AND c.geometry && buf.g AND ST_Intersects(c.geometry, buf.g)`;
        return rows[0].residents;
    }
    async inhabitedCells(versionId, minResidents) {
        const rows = await this.prisma.$queryRaw `
      SELECT round(ST_Y(ST_Centroid(geometry))::numeric, 6)::float8 AS lat,
             round(ST_X(ST_Centroid(geometry))::numeric, 6)::float8 AS lng,
             population_estimate::float8 AS residents
        FROM population_grid_cells
       WHERE dataset_version_id = ${versionId}::uuid AND population_estimate >= ${minResidents}::float8
       ORDER BY lat, lng`;
        return rows;
    }
    async residentsAround(versionId, points, radiusM) {
        if (!points.length)
            return [];
        const lngs = points.map((p) => p.lng);
        const lats = points.map((p) => p.lat);
        const rows = await this.prisma.$queryRaw `
      SELECT p.i::int AS i,
             COALESCE(SUM(
               CASE WHEN ST_CoveredBy(c.geometry, b.g) THEN c.population_estimate
                    ELSE c.population_estimate * ST_Area(ST_Intersection(c.geometry, b.g)) / ST_Area(c.geometry) END
             ), 0)::float8 AS residents
        FROM unnest(${lngs}::float8[], ${lats}::float8[]) WITH ORDINALITY AS p(lng, lat, i)
        CROSS JOIN LATERAL (
          SELECT ST_Buffer(ST_SetSRID(ST_MakePoint(p.lng, p.lat), 4326)::geography, ${radiusM}::float8)::geometry AS g
        ) b
        LEFT JOIN population_grid_cells c
          ON c.dataset_version_id = ${versionId}::uuid AND c.geometry && b.g AND ST_Intersects(c.geometry, b.g)
       GROUP BY p.i ORDER BY p.i`;
        return rows.map((r) => r.residents);
    }
};
PopulationRepository = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [PrismaService])
], PopulationRepository);
export { PopulationRepository };
//# sourceMappingURL=population.repository.js.map