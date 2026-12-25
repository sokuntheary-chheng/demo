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
export const ROAD_CLASSES = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary'];
let RoadRepository = class RoadRepository {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async nearest(versionId, at, maxM) {
        const rows = await this.prisma.$queryRaw `
      WITH pt AS (SELECT ST_SetSRID(ST_MakePoint(${at.lng}::float8, ${at.lat}::float8), 4326)::geography AS g)
      SELECT r.road_type, r.name, ST_Distance(r.geometry::geography, pt.g)::float8 AS distance_m
        FROM road_segments r, pt
       WHERE r.dataset_version_id = ${versionId}::uuid AND ST_DWithin(r.geometry::geography, pt.g, ${maxM}::float8)
       ORDER BY distance_m
       LIMIT 1`;
        if (!rows.length)
            return null;
        const r = rows[0];
        const classIndex = ROAD_CLASSES.indexOf(r.road_type);
        return { distanceM: r.distance_m, classIndex, roadType: r.road_type, name: r.name };
    }
    async lengthWithin(versionId, at, radiusM) {
        const rows = await this.prisma.$queryRaw `
      WITH buf AS (
        SELECT ST_Buffer(ST_SetSRID(ST_MakePoint(${at.lng}::float8, ${at.lat}::float8), 4326)::geography, ${radiusM}::float8)::geometry AS g
      )
      SELECT COALESCE(SUM(ST_Length(ST_Intersection(r.geometry, buf.g)::geography)), 0)::float8 AS metres
        FROM road_segments r, buf
       WHERE r.dataset_version_id = ${versionId}::uuid AND r.geometry && buf.g AND ST_Intersects(r.geometry, buf.g)`;
        return rows[0].metres;
    }
    async lengthsAround(versionId, points, radiusM) {
        if (!points.length)
            return [];
        const lngs = points.map((p) => p.lng);
        const lats = points.map((p) => p.lat);
        const rows = await this.prisma.$queryRaw `
      SELECT p.i::int AS i, COALESCE(SUM(ST_Length(ST_Intersection(r.geometry, b.g)::geography)), 0)::float8 AS metres
        FROM unnest(${lngs}::float8[], ${lats}::float8[]) WITH ORDINALITY AS p(lng, lat, i)
        CROSS JOIN LATERAL (
          SELECT ST_Buffer(ST_SetSRID(ST_MakePoint(p.lng, p.lat), 4326)::geography, ${radiusM}::float8)::geometry AS g
        ) b
        LEFT JOIN road_segments r
          ON r.dataset_version_id = ${versionId}::uuid AND r.geometry && b.g AND ST_Intersects(r.geometry, b.g)
       GROUP BY p.i ORDER BY p.i`;
        return rows.map((r) => r.metres);
    }
    async nearestAround(versionId, points, maxM) {
        if (!points.length)
            return [];
        const lngs = points.map((p) => p.lng);
        const lats = points.map((p) => p.lat);
        const rows = await this.prisma.$queryRaw `
      SELECT p.i::int AS i, n.road_type, n.name, n.distance_m
        FROM unnest(${lngs}::float8[], ${lats}::float8[]) WITH ORDINALITY AS p(lng, lat, i)
        LEFT JOIN LATERAL (
          SELECT r.road_type, r.name,
                 ST_Distance(r.geometry::geography, ST_SetSRID(ST_MakePoint(p.lng, p.lat), 4326)::geography)::float8 AS distance_m
            FROM road_segments r
           WHERE r.dataset_version_id = ${versionId}::uuid
             AND ST_DWithin(r.geometry::geography, ST_SetSRID(ST_MakePoint(p.lng, p.lat), 4326)::geography, ${maxM}::float8)
           ORDER BY distance_m
           LIMIT 1
        ) n ON TRUE
       ORDER BY p.i`;
        return rows.map((r) => r.road_type === null || r.distance_m === null
            ? null
            : {
                distanceM: r.distance_m,
                classIndex: ROAD_CLASSES.indexOf(r.road_type),
                roadType: r.road_type,
                name: r.name,
            });
    }
};
RoadRepository = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [PrismaService])
], RoadRepository);
export { RoadRepository };
//# sourceMappingURL=road.repository.js.map