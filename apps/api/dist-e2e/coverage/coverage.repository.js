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
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
export function areaGeometry(selection) {
    if (!selection?.districtIds.length) {
        return Prisma.sql `SELECT ST_Union(boundary) AS g FROM geographic_areas WHERE area_type = 'district' AND boundary IS NOT NULL`;
    }
    const chosen = Prisma.sql `d.area_type = 'district' AND d.boundary IS NOT NULL AND d.id = ANY(${selection.districtIds}::uuid[])`;
    if (!selection.sangkatPcodes.length) {
        return Prisma.sql `SELECT ST_Union(d.boundary) AS g FROM geographic_areas d WHERE ${chosen}`;
    }
    return Prisma.sql `
    SELECT ST_Union(COALESCE(part.g, d.boundary)) AS g
      FROM geographic_areas d
      LEFT JOIN LATERAL (
        SELECT ST_CollectionExtract(ST_Intersection(ST_Union(s.boundary), d.boundary), 3) AS g
          FROM sangkats s
         WHERE s.khan_code = d.code AND s.pcode = ANY(${selection.sangkatPcodes}::text[])
      ) part ON true
     WHERE ${chosen}`;
}
let CoverageRepository = class CoverageRepository {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async counts(versions, competitorCategories, selection) {
        const area = areaGeometry(selection);
        const one = async (sql) => (await this.prisma.$queryRaw(sql))[0].v;
        const areaKm2 = await one(Prisma.sql `WITH area AS (${area}) SELECT COALESCE(ST_Area(g::geography) / 1e6, 0)::float8 AS v FROM area`);
        const places = versions.places
            ? await one(Prisma.sql `WITH area AS (${area})
          SELECT count(*)::int AS v FROM points_of_interest p, area
           WHERE p.dataset_version_id = ${versions.places}::uuid AND p.is_active AND ST_Covers(area.g, p.location::geometry)`)
            : 0;
        const competitors = competitorCategories && versions.places
            ? await one(Prisma.sql `WITH area AS (${area})
            SELECT count(*)::int AS v FROM points_of_interest p, area
             WHERE p.dataset_version_id = ${versions.places}::uuid AND p.is_active AND p.subcategory = ANY(${competitorCategories}::text[])
               AND ST_Covers(area.g, p.location::geometry)`)
            : competitorCategories
                ? 0
                : null;
        const roadsKm = versions.roads
            ? await one(Prisma.sql `WITH area AS (${area})
          SELECT (COALESCE(SUM(ST_Length(ST_Intersection(r.geometry, area.g)::geography)), 0) / 1000)::float8 AS v
            FROM road_segments r, area
           WHERE r.dataset_version_id = ${versions.roads}::uuid AND r.geometry && area.g AND ST_Intersects(r.geometry, area.g)`)
            : 0;
        const population = versions.population
            ? await one(Prisma.sql `WITH area AS (${area})
          SELECT COALESCE(SUM(c.population_estimate), 0)::float8 AS v FROM population_grid_cells c, area
           WHERE c.dataset_version_id = ${versions.population}::uuid AND c.geometry && area.g
             AND ST_Covers(area.g, ST_Centroid(c.geometry))`)
            : 0;
        const waterBodies = versions.water
            ? await one(Prisma.sql `WITH area AS (${area})
          SELECT count(*)::int AS v FROM water_bodies w, area
           WHERE w.dataset_version_id = ${versions.water}::uuid AND w.geometry && area.g AND ST_Intersects(w.geometry, area.g)`)
            : null;
        return { areaKm2, places, roadsKm, population, waterBodies, competitors };
    }
};
CoverageRepository = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [PrismaService])
], CoverageRepository);
export { CoverageRepository };
//# sourceMappingURL=coverage.repository.js.map