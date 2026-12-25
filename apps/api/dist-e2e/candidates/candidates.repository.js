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
import { areaGeometry } from '../coverage/coverage.repository.js';
const METRIC_SRID = 32648;
const DEGREES_PER_METRE = 1 / 111_000;
function flagged(o) {
    const water = o.waterVersion
        ? Prisma.sql `EXISTS (
        SELECT 1 FROM water_bodies w
         WHERE w.dataset_version_id = ${o.waterVersion}::uuid
           AND w.geometry && ST_Transform(c.c, 4326) AND ST_Intersects(w.geometry, ST_Transform(c.c, 4326))
      )`
        : Prisma.sql `false`;
    const expand = o.accessM * DEGREES_PER_METRE * 1.2;
    return Prisma.sql `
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
let CandidatesRepository = class CandidatesRepository {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async counts(o) {
        const rows = await this.prisma.$queryRaw(Prisma.sql `
      ${flagged(o)}
      SELECT count(*)::int AS total,
             (count(*) FILTER (WHERE in_water))::int AS water,
             (count(*) FILTER (WHERE NOT in_water AND no_road))::int AS "noRoad",
             (count(*) FILTER (WHERE NOT in_water AND NOT no_road))::int AS kept
        FROM flagged`);
        return rows[0];
    }
    async cells(o) {
        return this.prisma.$queryRaw(Prisma.sql `
      ${flagged(o)}
      SELECT round(ST_X(pt)::numeric, 6)::float8 AS lng, round(ST_Y(pt)::numeric, 6)::float8 AS lat
        FROM flagged WHERE NOT in_water AND NOT no_road
       ORDER BY lat, lng`);
    }
};
CandidatesRepository = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [PrismaService])
], CandidatesRepository);
export { CandidatesRepository };
//# sourceMappingURL=candidates.repository.js.map