import { Injectable } from '@nestjs/common';
import type { AreaSelection } from '@where2open/contracts';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { areaGeometry } from '../coverage/coverage.repository.js';

/** UTM zone 48N: metres, correct for Phnom Penh (104.9 E). Cells are squares in this projection. */
const METRIC_SRID = 32648;
const DEGREES_PER_METRE = 1 / 111_000;

export interface GridOptions {
  cellM: number;
  accessM: number;
  roadsVersion: string;
  waterVersion: string | null;
  selection?: AreaSelection;
}

export interface GridCounts {
  total: number;
  water: number;
  noRoad: number;
  kept: number;
}

function flagged(o: GridOptions): Prisma.Sql {
  const water = o.waterVersion
    ? Prisma.sql`EXISTS (
        SELECT 1 FROM water_bodies w
         WHERE w.dataset_version_id = ${o.waterVersion}::uuid
           AND w.geometry && ST_Transform(c.c, 4326) AND ST_Intersects(w.geometry, ST_Transform(c.c, 4326))
      )`
    : Prisma.sql`false`;
  const expand = o.accessM * DEGREES_PER_METRE * 1.2;
  return Prisma.sql`
    WITH area AS (${areaGeometry(o.selection)}),
    proj AS (SELECT ST_Transform(g, ${METRIC_SRID}::int) AS g FROM area),
    grid AS (SELECT (ST_SquareGrid(${o.cellM}::float8, proj.g)).geom AS cell FROM proj),
    cells AS (SELECT g.cell, ST_Centroid(g.cell) AS c FROM grid g, proj WHERE ST_Covers(proj.g, ST_Centroid(g.cell))),
    flagged AS (
      SELECT ST_Transform(c.c, 4326) AS pt,
             ${water} AS in_water,
             NOT EXISTS (
               SELECT 1 FROM road_segments r
                WHERE r.dataset_version_id = ${o.roadsVersion}::uuid
                  AND r.geometry && ST_Expand(ST_Transform(c.c, 4326), ${expand}::float8)
                  AND ST_DWithin(r.geometry::geography, ST_Transform(c.c, 4326)::geography, ${o.accessM}::float8)
             ) AS no_road
        FROM cells c
    )`;
}

@Injectable()
export class CandidatesRepository {
  constructor(private readonly prisma: PrismaService) {}

  async counts(o: GridOptions): Promise<GridCounts> {
    const rows = await this.prisma.$queryRaw<GridCounts[]>(Prisma.sql`
      ${flagged(o)}
      SELECT count(*)::int AS total,
             (count(*) FILTER (WHERE in_water))::int AS water,
             (count(*) FILTER (WHERE NOT in_water AND no_road))::int AS "noRoad",
             (count(*) FILTER (WHERE NOT in_water AND NOT no_road))::int AS kept
        FROM flagged`);
    return rows[0];
  }

  /** Centres of the cells that survive both filters, in a stable order. */
  async cells(o: GridOptions): Promise<Array<{ lng: number; lat: number }>> {
    return this.prisma.$queryRaw<Array<{ lng: number; lat: number }>>(Prisma.sql`
      ${flagged(o)}
      SELECT round(ST_X(pt)::numeric, 6)::float8 AS lng, round(ST_Y(pt)::numeric, 6)::float8 AS lat
        FROM flagged WHERE NOT in_water AND NOT no_road
       ORDER BY lat, lng`);
  }
}
