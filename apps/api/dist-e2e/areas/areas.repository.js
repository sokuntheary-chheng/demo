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
let AreasRepository = class AreasRepository {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async sangkats(v, subcategories) {
        return this.prisma.$queryRaw `
      WITH pl AS (
        SELECT sangkat_pcode,
               count(*)::int AS places,
               count(*) FILTER (WHERE ${subcategories}::text[] IS NOT NULL AND subcategory = ANY(${subcategories}::text[]))::int AS category_places
          FROM points_of_interest
         WHERE dataset_version_id = ${v.places}::uuid AND is_active AND sangkat_pcode IS NOT NULL
         GROUP BY sangkat_pcode
      ), rd AS (
        SELECT s.pcode, sum(ST_Length(ST_Intersection(r.geometry, s.boundary)::geography)) / 1000.0 AS road_km
          FROM sangkats s
          JOIN road_segments r ON r.dataset_version_id = ${v.roads}::uuid AND ST_Intersects(r.geometry, s.boundary)
         WHERE s.dataset_version_id = ${v.sangkats}::uuid
         GROUP BY s.pcode
      )
      SELECT s.pcode,
             s.name,
             s.name_km AS "nameKm",
             s.khan_code AS "khanCode",
             k.name AS "khanName",
             COALESCE(s.population, 0)::int AS population,
             COALESCE(s.area_km2, 0)::float8 AS "areaKm2",
             COALESCE(s.data_coverage, 'Low') AS "dataCoverage",
             COALESCE(pl.places, 0)::int AS places,
             COALESCE(pl.category_places, 0)::int AS "categoryPlaces",
             COALESCE(rd.road_km, 0)::float8 AS "roadKm"
        FROM sangkats s
        LEFT JOIN pl ON pl.sangkat_pcode = s.pcode
        LEFT JOIN rd ON rd.pcode = s.pcode
        LEFT JOIN geographic_areas k
               ON k.area_type = 'district' AND k.code = s.khan_code AND k.source_dataset_version_id = ${v.khans}::uuid
       WHERE s.dataset_version_id = ${v.sangkats}::uuid
       ORDER BY s.pcode`;
    }
    async sangkatAt(sangkatVersionId, at) {
        const rows = await this.prisma.$queryRaw `
      SELECT pcode FROM sangkats
       WHERE dataset_version_id = ${sangkatVersionId}::uuid
         AND ST_Covers(boundary, ST_SetSRID(ST_MakePoint(${at.lng}::float8, ${at.lat}::float8), 4326))
       ORDER BY pcode
       LIMIT 1`;
        return rows[0]?.pcode ?? null;
    }
    async categoryCounts(placesVersionId, pcode) {
        return this.prisma.$queryRaw `
      SELECT category, subcategory, count(*)::int AS count
        FROM points_of_interest
       WHERE dataset_version_id = ${placesVersionId}::uuid AND is_active AND sangkat_pcode = ${pcode}
       GROUP BY category, subcategory
       ORDER BY count(*) DESC, subcategory`;
    }
    async roadKmByType(v, pcode) {
        return this.prisma.$queryRaw `
      SELECT r.road_type AS type, sum(ST_Length(ST_Intersection(r.geometry, s.boundary)::geography))::float8 / 1000.0 AS km
        FROM sangkats s
        JOIN road_segments r ON r.dataset_version_id = ${v.roads}::uuid AND ST_Intersects(r.geometry, s.boundary)
       WHERE s.dataset_version_id = ${v.sangkats}::uuid AND s.pcode = ${pcode}
       GROUP BY r.road_type
       ORDER BY km DESC`;
    }
    async knownSubcategories(placesVersionId) {
        const rows = await this.prisma.$queryRaw `
      SELECT DISTINCT subcategory FROM points_of_interest
       WHERE dataset_version_id = ${placesVersionId}::uuid AND is_active AND subcategory IS NOT NULL
       ORDER BY subcategory`;
        return rows.map((r) => r.subcategory);
    }
};
AreasRepository = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [PrismaService])
], AreasRepository);
export { AreasRepository };
//# sourceMappingURL=areas.repository.js.map