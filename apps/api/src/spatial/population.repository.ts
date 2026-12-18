import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Point } from './datasets.js';

export interface PopulationCell {
  lat: number;
  lng: number;
  residents: number;
}

@Injectable()
export class PopulationRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Residents inside the circle, area-weighted: each cell contributes its population times the share of
   * the cell that lies inside the buffer. (Counting whole cells by centroid overstated the 1 km figure by 4.7%.)
   */
  async residentsWithin(versionId: string, at: Point, radiusM: number): Promise<number> {
    const rows = await this.prisma.$queryRaw<{ residents: number }[]>`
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

  /** Cell centres with at least `minResidents` people, ordered by latitude then longitude. */
  async inhabitedCells(versionId: string, minResidents: number): Promise<PopulationCell[]> {
    const rows = await this.prisma.$queryRaw<{ lat: number; lng: number; residents: number }[]>`
      SELECT round(ST_Y(ST_Centroid(geometry))::numeric, 6)::float8 AS lat,
             round(ST_X(ST_Centroid(geometry))::numeric, 6)::float8 AS lng,
             population_estimate::float8 AS residents
        FROM population_grid_cells
       WHERE dataset_version_id = ${versionId}::uuid AND population_estimate >= ${minResidents}::float8
       ORDER BY lat, lng`;
    return rows;
  }

  /** Residents within the radius of each point (same area-weighted method as residentsWithin), in point order. */
  async residentsAround(versionId: string, points: Point[], radiusM: number): Promise<number[]> {
    if (!points.length) return [];
    const lngs = points.map((p) => p.lng);
    const lats = points.map((p) => p.lat);
    const rows = await this.prisma.$queryRaw<{ i: number; residents: number }[]>`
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
}
