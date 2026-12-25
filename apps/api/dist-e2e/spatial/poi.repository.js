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
let PoiRepository = class PoiRepository {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async countWithin(versionId, at, radiusM, subcategories) {
        if (!subcategories.length)
            return 0;
        const rows = await this.prisma.$queryRaw `
      SELECT count(*)::int AS n
        FROM points_of_interest
       WHERE dataset_version_id = ${versionId}::uuid AND is_active
         AND subcategory = ANY(${subcategories}::text[])
         AND ST_DWithin(location, ST_SetSRID(ST_MakePoint(${at.lng}::float8, ${at.lat}::float8), 4326)::geography, ${radiusM}::float8)`;
        return rows[0].n;
    }
    async nearestWithin(versionId, at, radiusM, subcategories, limit) {
        if (!subcategories.length)
            return [];
        const rows = await this.prisma.$queryRaw `
      WITH pt AS (SELECT ST_SetSRID(ST_MakePoint(${at.lng}::float8, ${at.lat}::float8), 4326)::geography AS g)
      SELECT p.name, p.subcategory, ST_Distance(p.location, pt.g)::float8 AS distance_m,
             ST_X(p.location::geometry)::float8 AS lng, ST_Y(p.location::geometry)::float8 AS lat
        FROM points_of_interest p, pt
       WHERE p.dataset_version_id = ${versionId}::uuid AND p.is_active
         AND p.subcategory = ANY(${subcategories}::text[])
         AND ST_DWithin(p.location, pt.g, ${radiusM}::float8)
       ORDER BY distance_m
       LIMIT ${limit}::int`;
        return rows.map((r) => ({ name: r.name, subcategory: r.subcategory, distanceM: r.distance_m, lng: r.lng, lat: r.lat }));
    }
    async countCitywide(versionId, subcategories) {
        if (!subcategories.length)
            return 0;
        const rows = await this.prisma.$queryRaw `
      SELECT count(*)::int AS n FROM points_of_interest
       WHERE dataset_version_id = ${versionId}::uuid AND is_active AND subcategory = ANY(${subcategories}::text[])`;
        return rows[0].n;
    }
    async countsAround(versionId, points, radiusM, subcategories) {
        if (!points.length)
            return [];
        const lngs = points.map((p) => p.lng);
        const lats = points.map((p) => p.lat);
        const rows = await this.prisma.$queryRaw `
      SELECT p.i::int AS i, count(poi.id)::int AS n
        FROM unnest(${lngs}::float8[], ${lats}::float8[]) WITH ORDINALITY AS p(lng, lat, i)
        LEFT JOIN points_of_interest poi
          ON poi.dataset_version_id = ${versionId}::uuid AND poi.is_active
         AND poi.subcategory = ANY(${subcategories}::text[])
         AND ST_DWithin(poi.location, ST_SetSRID(ST_MakePoint(p.lng, p.lat), 4326)::geography, ${radiusM}::float8)
       GROUP BY p.i ORDER BY p.i`;
        return rows.map((r) => r.n);
    }
};
PoiRepository = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [PrismaService])
], PoiRepository);
export { PoiRepository };
//# sourceMappingURL=poi.repository.js.map