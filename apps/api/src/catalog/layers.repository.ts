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

export interface PlaceHit {
  name: string;
  category: string | null;
  subcategory: string | null;
  lng: number;
  lat: number;
}

@Injectable()
export class LayersRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Places whose name contains the text, names that start with it first. `%`, `_` and `\` in the text match themselves. */
  async searchPlaces(versionId: string, text: string, limit: number): Promise<PlaceHit[]> {
    const escaped = text.replace(/[\\%_]/g, (c) => `\\${c}`);
    const contains = `%${escaped}%`;
    const starts = `${escaped}%`;
    return this.prisma.$queryRaw<PlaceHit[]>`
      SELECT name, category, subcategory, ST_X(location::geometry) AS lng, ST_Y(location::geometry) AS lat
        FROM points_of_interest
       WHERE dataset_version_id = ${versionId}::uuid
         AND is_active AND name IS NOT NULL AND location IS NOT NULL
         AND name ILIKE ${contains}
       ORDER BY (name ILIKE ${starts}) DESC, length(name), name
       LIMIT ${limit}::int`;
  }

  async pois(versionId: string, bbox: BBox, subcategories: string[] | null, limit: number): Promise<unknown[]> {
    const rows = await this.prisma.$queryRaw<FeatureRow[]>`
      SELECT jsonb_build_object(
               'type', 'Feature',
               'geometry', ST_AsGeoJSON(location::geometry)::jsonb,
               'properties', jsonb_build_object('name', name, 'category', category, 'subcategory', subcategory)
             ) AS feature
        FROM points_of_interest
       WHERE dataset_version_id = ${versionId}::uuid AND is_active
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

  async sangkats(versionId: string): Promise<unknown[]> {
    const rows = await this.prisma.$queryRaw<FeatureRow[]>`
      SELECT jsonb_build_object(
               'type', 'Feature',
               'geometry', ST_AsGeoJSON(boundary, 5)::jsonb,
               'properties', jsonb_build_object(
                 'pcode', pcode, 'name', name, 'nameKm', name_km, 'khanCode', khan_code,
                 'population', population, 'dataCoverage', data_coverage)
             ) AS feature
        FROM sangkats
       WHERE dataset_version_id = ${versionId}::uuid
       ORDER BY pcode`;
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
