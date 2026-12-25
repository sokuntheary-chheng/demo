import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

export interface SangkatRow {
  pcode: string;
  name: string;
  nameKm: string | null;
  khanCode: string;
  khanName: string | null;
  population: number;
  areaKm2: number;
  dataCoverage: string;
  places: number;
  categoryPlaces: number;
  roadKm: number;
}

export interface CategoryCount {
  category: string | null;
  subcategory: string;
  count: number;
}

export interface RoadTypeKm {
  type: string;
  km: number;
}

export interface VersionIds {
  sangkats: string;
  places: string;
  roads: string;
  khans: string | null;
}

@Injectable()
export class AreasRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Every sangkat with its place count (all places, and those in the given sub-categories), road length inside its
   * boundary and khan name. Place counts come from the sangkat_pcode tag, so no spatial join runs per request;
   * road km intersects the 2,478 major road segments with the 105 boundaries through the GiST indexes.
   */
  async sangkats(v: VersionIds, subcategories: string[] | null): Promise<SangkatRow[]> {
    return this.prisma.$queryRaw<SangkatRow[]>`
      WITH pl AS (
        SELECT sangkat_pcode,
               count(*)::int AS places,
               count(*) FILTER (WHERE ${subcategories}::text[] IS NOT NULL AND subcategory = ANY(${subcategories}::text[]))::int AS category_places
          FROM points_of_interest
         WHERE dataset_version_id = ${v.places}::uuid AND is_active AND sangkat_pcode IS NOT NULL
         GROUP BY sangkat_pcode
      ), rd AS (
        SELECT s.pcode, sum(ST_Length(ST_Intersection(r.geometry, s.boundary)::geography)) / 1000.0 AS road_km
          FROM sangkats s
          JOIN road_segments r ON r.dataset_version_id = ${v.roads}::uuid AND ST_Intersects(r.geometry, s.boundary)
         WHERE s.dataset_version_id = ${v.sangkats}::uuid
         GROUP BY s.pcode
      )
      SELECT s.pcode,
             s.name,
             s.name_km AS "nameKm",
             s.khan_code AS "khanCode",
             k.name AS "khanName",
             COALESCE(s.population, 0)::int AS population,
             COALESCE(s.area_km2, 0)::float8 AS "areaKm2",
             COALESCE(s.data_coverage, 'Low') AS "dataCoverage",
             COALESCE(pl.places, 0)::int AS places,
             COALESCE(pl.category_places, 0)::int AS "categoryPlaces",
             COALESCE(rd.road_km, 0)::float8 AS "roadKm"
        FROM sangkats s
        LEFT JOIN pl ON pl.sangkat_pcode = s.pcode
        LEFT JOIN rd ON rd.pcode = s.pcode
        LEFT JOIN geographic_areas k
               ON k.area_type = 'district' AND k.code = s.khan_code AND k.source_dataset_version_id = ${v.khans}::uuid
       WHERE s.dataset_version_id = ${v.sangkats}::uuid
       ORDER BY s.pcode`;
  }

  /** The sangkat that contains the point, or null when it lies outside every sangkat. */
  async sangkatAt(sangkatVersionId: string, at: { lng: number; lat: number }): Promise<string | null> {
    const rows = await this.prisma.$queryRaw<Array<{ pcode: string }>>`
      SELECT pcode FROM sangkats
       WHERE dataset_version_id = ${sangkatVersionId}::uuid
         AND ST_Covers(boundary, ST_SetSRID(ST_MakePoint(${at.lng}::float8, ${at.lat}::float8), 4326))
       ORDER BY pcode
       LIMIT 1`;
    return rows[0]?.pcode ?? null;
  }

  async categoryCounts(placesVersionId: string, pcode: string): Promise<CategoryCount[]> {
    return this.prisma.$queryRaw<CategoryCount[]>`
      SELECT category, subcategory, count(*)::int AS count
        FROM points_of_interest
       WHERE dataset_version_id = ${placesVersionId}::uuid AND is_active AND sangkat_pcode = ${pcode}
       GROUP BY category, subcategory
       ORDER BY count(*) DESC, subcategory`;
  }

  async roadKmByType(v: VersionIds, pcode: string): Promise<RoadTypeKm[]> {
    return this.prisma.$queryRaw<RoadTypeKm[]>`
      SELECT r.road_type AS type, sum(ST_Length(ST_Intersection(r.geometry, s.boundary)::geography))::float8 / 1000.0 AS km
        FROM sangkats s
        JOIN road_segments r ON r.dataset_version_id = ${v.roads}::uuid AND ST_Intersects(r.geometry, s.boundary)
       WHERE s.dataset_version_id = ${v.sangkats}::uuid AND s.pcode = ${pcode}
       GROUP BY r.road_type
       ORDER BY km DESC`;
  }

  async knownSubcategories(placesVersionId: string): Promise<string[]> {
    const rows = await this.prisma.$queryRaw<Array<{ subcategory: string }>>`
      SELECT DISTINCT subcategory FROM points_of_interest
       WHERE dataset_version_id = ${placesVersionId}::uuid AND is_active AND subcategory IS NOT NULL
       ORDER BY subcategory`;
    return rows.map((r) => r.subcategory);
  }
}
