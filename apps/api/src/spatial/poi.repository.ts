import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Point } from './datasets.js';

export interface NearbyPlace {
  name: string | null;
  subcategory: string;
  distanceM: number;
  lng: number;
  lat: number;
}

@Injectable()
export class PoiRepository {
  constructor(private readonly prisma: PrismaService) {}

  async countWithin(versionId: string, at: Point, radiusM: number, subcategories: string[]): Promise<number> {
    if (!subcategories.length) return 0;
    const rows = await this.prisma.$queryRaw<{ n: number }[]>`
      SELECT count(*)::int AS n
        FROM points_of_interest
       WHERE dataset_version_id = ${versionId}::uuid AND is_active
         AND subcategory = ANY(${subcategories}::text[])
         AND ST_DWithin(location, ST_SetSRID(ST_MakePoint(${at.lng}::float8, ${at.lat}::float8), 4326)::geography, ${radiusM}::float8)`;
    return rows[0].n;
  }

  async nearestWithin(
    versionId: string,
    at: Point,
    radiusM: number,
    subcategories: string[],
    limit: number,
  ): Promise<NearbyPlace[]> {
    if (!subcategories.length) return [];
    const rows = await this.prisma.$queryRaw<
      { name: string | null; subcategory: string; distance_m: number; lng: number; lat: number }[]
    >`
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

  async countCitywide(versionId: string, subcategories: string[]): Promise<number> {
    if (!subcategories.length) return 0;
    const rows = await this.prisma.$queryRaw<{ n: number }[]>`
      SELECT count(*)::int AS n FROM points_of_interest
       WHERE dataset_version_id = ${versionId}::uuid AND is_active AND subcategory = ANY(${subcategories}::text[])`;
    return rows[0].n;
  }

  /** Count per sample point, in the order of `points`. Used to build the city reference percentiles. */
  async countsAround(versionId: string, points: Point[], radiusM: number, subcategories: string[]): Promise<number[]> {
    if (!points.length) return [];
    const lngs = points.map((p) => p.lng);
    const lats = points.map((p) => p.lat);
    const rows = await this.prisma.$queryRaw<{ i: number; n: number }[]>`
      SELECT p.i::int AS i, count(poi.id)::int AS n
        FROM unnest(${lngs}::float8[], ${lats}::float8[]) WITH ORDINALITY AS p(lng, lat, i)
        LEFT JOIN points_of_interest poi
          ON poi.dataset_version_id = ${versionId}::uuid AND poi.is_active
         AND poi.subcategory = ANY(${subcategories}::text[])
         AND ST_DWithin(poi.location, ST_SetSRID(ST_MakePoint(p.lng, p.lat), 4326)::geography, ${radiusM}::float8)
       GROUP BY p.i ORDER BY p.i`;
    return rows.map((r) => r.n);
  }
}
