import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Point } from './datasets.js';

export interface Khan {
  code: string;
  name: string;
}

export interface Bounds {
  west: number;
  south: number;
  east: number;
  north: number;
}

@Injectable()
export class AreaRepository {
  constructor(private readonly prisma: PrismaService) {}

  async khanAt(versionId: string, at: Point): Promise<Khan | null> {
    const rows = await this.prisma.$queryRaw<{ code: string; name: string }[]>`
      SELECT code, name FROM geographic_areas
       WHERE source_dataset_version_id = ${versionId}::uuid AND area_type = 'district'
         AND ST_Covers(boundary, ST_SetSRID(ST_MakePoint(${at.lng}::float8, ${at.lat}::float8), 4326))
       LIMIT 1`;
    return rows[0] ?? null;
  }

  async bounds(versionId: string): Promise<Bounds | null> {
    const rows = await this.prisma.$queryRaw<
      { west: number | null; south: number | null; east: number | null; north: number | null }[]
    >`
      SELECT ST_XMin(e)::float8 AS west, ST_YMin(e)::float8 AS south, ST_XMax(e)::float8 AS east, ST_YMax(e)::float8 AS north
        FROM (SELECT ST_Extent(boundary) AS e FROM geographic_areas
               WHERE source_dataset_version_id = ${versionId}::uuid AND area_type = 'district') x`;
    const r = rows[0];
    if (!r || r.west === null || r.south === null || r.east === null || r.north === null) return null;
    return { west: r.west, south: r.south, east: r.east, north: r.north };
  }
}
