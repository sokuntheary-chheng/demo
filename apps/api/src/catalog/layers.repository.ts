import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

export interface BBox {
  west: number;
  south: number;
  east: number;
  north: number;
}

interface FeatureRow {
  feature: unknown;
}

@Injectable()
export class LayersRepository {
  constructor(private readonly prisma: PrismaService) {}

  async pois(versionId: string, bbox: BBox, subcategories: string[] | null, limit: number): Promise<unknown[]> {
    const rows = await this.prisma.$queryRaw<FeatureRow[]>`
      SELECT jsonb_build_object(
               'type', 'Feature',
               'geometry', ST_AsGeoJSON(location::geometry)::jsonb,
               'properties', jsonb_build_object('name', name, 'category', category, 'subcategory', subcategory)
             ) AS feature
        FROM points_of_interest
       WHERE dataset_version_id = ${versionId}::uuid
         AND location::geometry && ST_MakeEnvelope(${bbox.west}::float8, ${bbox.south}::float8, ${bbox.east}::float8, ${bbox.north}::float8, 4326)
         AND (${subcategories}::text[] IS NULL OR subcategory = ANY(${subcategories}::text[]))
       LIMIT ${limit}::int`;
    return rows.map((r) => r.feature);
  }

  async khans(versionId: string): Promise<unknown[]> {
    const rows = await this.prisma.$queryRaw<FeatureRow[]>`
      SELECT jsonb_build_object(
               'type', 'Feature',
               'geometry', ST_AsGeoJSON(boundary, 5)::jsonb,
               'properties', jsonb_build_object('code', code, 'name', name)
             ) AS feature
        FROM geographic_areas
       WHERE source_dataset_version_id = ${versionId}::uuid AND area_type = 'district' AND boundary IS NOT NULL
       ORDER BY name`;
    return rows.map((r) => r.feature);
  }

  async popgrid(versionId: string, bbox: BBox, limit: number): Promise<unknown[]> {
    const rows = await this.prisma.$queryRaw<FeatureRow[]>`
      SELECT jsonb_build_object(
               'type', 'Feature',
               'geometry', ST_AsGeoJSON(geometry, 5)::jsonb,
               'properties', jsonb_build_object('residents', population_estimate::float8)
             ) AS feature
        FROM population_grid_cells
       WHERE dataset_version_id = ${versionId}::uuid
         AND geometry && ST_MakeEnvelope(${bbox.west}::float8, ${bbox.south}::float8, ${bbox.east}::float8, ${bbox.north}::float8, 4326)
       LIMIT ${limit}::int`;
    return rows.map((r) => r.feature);
  }

  async roads(versionId: string, bbox: BBox, limit: number): Promise<unknown[]> {
    const rows = await this.prisma.$queryRaw<FeatureRow[]>`
      SELECT jsonb_build_object(
               'type', 'Feature',
               'geometry', ST_AsGeoJSON(geometry, 5)::jsonb,
               'properties', jsonb_build_object('name', name, 'roadType', road_type)
             ) AS feature
        FROM road_segments
       WHERE dataset_version_id = ${versionId}::uuid
         AND geometry && ST_MakeEnvelope(${bbox.west}::float8, ${bbox.south}::float8, ${bbox.east}::float8, ${bbox.north}::float8, 4326)
       LIMIT ${limit}::int`;
    return rows.map((r) => r.feature);
  }
}
