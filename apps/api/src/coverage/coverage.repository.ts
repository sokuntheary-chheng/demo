import { Injectable } from '@nestjs/common';
import type { AreaSelection } from '@where2open/contracts';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

export interface DatasetVersions {
  places: string | null;
  roads: string | null;
  population: string | null;
  water: string | null;
}

export interface AreaCounts {
  areaKm2: number;
  places: number;
  roadsKm: number;
  population: number;
  waterBodies: number | null;
  competitors: number | null;
}

/**
 * The search polygon, shared by the SQL below: every district for the whole city, otherwise the chosen districts. A chosen
 * district with chosen sangkats is narrowed to those sangkats, trimmed to the district's own outline (the two boundary
 * sources differ slightly at the edges).
 */
export function areaGeometry(selection?: AreaSelection): Prisma.Sql {
  if (!selection?.districtIds.length) {
    return Prisma.sql`SELECT ST_Union(boundary) AS g FROM geographic_areas WHERE area_type = 'district' AND boundary IS NOT NULL`;
  }
  const chosen = Prisma.sql`d.area_type = 'district' AND d.boundary IS NOT NULL AND d.id = ANY(${selection.districtIds}::uuid[])`;
  if (!selection.sangkatPcodes.length) {
    return Prisma.sql`SELECT ST_Union(d.boundary) AS g FROM geographic_areas d WHERE ${chosen}`;
  }
  return Prisma.sql`
    SELECT ST_Union(COALESCE(part.g, d.boundary)) AS g
      FROM geographic_areas d
      LEFT JOIN LATERAL (
        SELECT ST_CollectionExtract(ST_Intersection(ST_Union(s.boundary), d.boundary), 3) AS g
          FROM sangkats s
         WHERE s.khan_code = d.code AND s.pcode = ANY(${selection.sangkatPcodes}::text[])
      ) part ON true
     WHERE ${chosen}`;
}

@Injectable()
export class CoverageRepository {
  constructor(private readonly prisma: PrismaService) {}

  async counts(versions: DatasetVersions, competitorCategories: string[] | null, selection?: AreaSelection): Promise<AreaCounts> {
    const area = areaGeometry(selection);
    const one = async <T>(sql: Prisma.Sql): Promise<T> => (await this.prisma.$queryRaw<{ v: T }[]>(sql))[0].v;

    const areaKm2 = await one<number>(Prisma.sql`WITH area AS (${area}) SELECT COALESCE(ST_Area(g::geography) / 1e6, 0)::float8 AS v FROM area`);
    const places = versions.places
      ? await one<number>(Prisma.sql`WITH area AS (${area})
          SELECT count(*)::int AS v FROM points_of_interest p, area
           WHERE p.dataset_version_id = ${versions.places}::uuid AND p.is_active AND ST_Covers(area.g, p.location::geometry)`)
      : 0;
    const competitors =
      competitorCategories && versions.places
        ? await one<number>(Prisma.sql`WITH area AS (${area})
            SELECT count(*)::int AS v FROM points_of_interest p, area
             WHERE p.dataset_version_id = ${versions.places}::uuid AND p.is_active AND p.subcategory = ANY(${competitorCategories}::text[])
               AND ST_Covers(area.g, p.location::geometry)`)
        : competitorCategories
          ? 0
          : null;
    const roadsKm = versions.roads
      ? await one<number>(Prisma.sql`WITH area AS (${area})
          SELECT (COALESCE(SUM(ST_Length(ST_Intersection(r.geometry, area.g)::geography)), 0) / 1000)::float8 AS v
            FROM road_segments r, area
           WHERE r.dataset_version_id = ${versions.roads}::uuid AND r.geometry && area.g AND ST_Intersects(r.geometry, area.g)`)
      : 0;
    const population = versions.population
      ? await one<number>(Prisma.sql`WITH area AS (${area})
          SELECT COALESCE(SUM(c.population_estimate), 0)::float8 AS v FROM population_grid_cells c, area
           WHERE c.dataset_version_id = ${versions.population}::uuid AND c.geometry && area.g
             AND ST_Covers(area.g, ST_Centroid(c.geometry))`)
      : 0;
    const waterBodies = versions.water
      ? await one<number>(Prisma.sql`WITH area AS (${area})
          SELECT count(*)::int AS v FROM water_bodies w, area
           WHERE w.dataset_version_id = ${versions.water}::uuid AND w.geometry && area.g AND ST_Intersects(w.geometry, area.g)`)
      : null;

    return { areaKm2, places, roadsKm, population, waterBodies, competitors };
  }
}
