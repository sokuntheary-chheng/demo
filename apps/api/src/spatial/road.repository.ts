import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Point } from './datasets.js';

export const ROAD_CLASSES = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary'] as const;

export interface NearestRoad {
  distanceM: number;
  classIndex: number;
  roadType: string;
  name: string | null;
}

@Injectable()
export class RoadRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Nearest mapped major road within maxM, or null when there is none. */
  async nearest(versionId: string, at: Point, maxM: number): Promise<NearestRoad | null> {
    const rows = await this.prisma.$queryRaw<{ road_type: string; name: string | null; distance_m: number }[]>`
      WITH pt AS (SELECT ST_SetSRID(ST_MakePoint(${at.lng}::float8, ${at.lat}::float8), 4326)::geography AS g)
      SELECT r.road_type, r.name, ST_Distance(r.geometry::geography, pt.g)::float8 AS distance_m
        FROM road_segments r, pt
       WHERE r.dataset_version_id = ${versionId}::uuid AND ST_DWithin(r.geometry::geography, pt.g, ${maxM}::float8)
       ORDER BY distance_m
       LIMIT 1`;
    if (!rows.length) return null;
    const r = rows[0];
    const classIndex = ROAD_CLASSES.indexOf(r.road_type as (typeof ROAD_CLASSES)[number]);
    return { distanceM: r.distance_m, classIndex, roadType: r.road_type, name: r.name };
  }

  /** Metres of mapped major road inside the circle (lines are clipped to the buffer). */
  async lengthWithin(versionId: string, at: Point, radiusM: number): Promise<number> {
    const rows = await this.prisma.$queryRaw<{ metres: number }[]>`
      WITH buf AS (
        SELECT ST_Buffer(ST_SetSRID(ST_MakePoint(${at.lng}::float8, ${at.lat}::float8), 4326)::geography, ${radiusM}::float8)::geometry AS g
      )
      SELECT COALESCE(SUM(ST_Length(ST_Intersection(r.geometry, buf.g)::geography)), 0)::float8 AS metres
        FROM road_segments r, buf
       WHERE r.dataset_version_id = ${versionId}::uuid AND r.geometry && buf.g AND ST_Intersects(r.geometry, buf.g)`;
    return rows[0].metres;
  }

  async lengthsAround(versionId: string, points: Point[], radiusM: number): Promise<number[]> {
    if (!points.length) return [];
    const lngs = points.map((p) => p.lng);
    const lats = points.map((p) => p.lat);
    const rows = await this.prisma.$queryRaw<{ i: number; metres: number }[]>`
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

  /** Nearest mapped major road within maxM of each point, in point order (null when none). */
  async nearestAround(versionId: string, points: Point[], maxM: number): Promise<Array<NearestRoad | null>> {
    if (!points.length) return [];
    const lngs = points.map((p) => p.lng);
    const lats = points.map((p) => p.lat);
    const rows = await this.prisma.$queryRaw<{ i: number; road_type: string | null; name: string | null; distance_m: number | null }[]>`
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
    return rows.map((r) =>
      r.road_type === null || r.distance_m === null
        ? null
        : {
            distanceM: r.distance_m,
            classIndex: ROAD_CLASSES.indexOf(r.road_type as (typeof ROAD_CLASSES)[number]),
            roadType: r.road_type,
            name: r.name,
          },
    );
  }
}
