import { Injectable } from '@nestjs/common';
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

/** The area polygon: one district, or the union of all districts for the whole city. Shared by the SQL below. */
export function areaGeometry(districtId?: string): Prisma.Sql {
  return districtId
    ? Prisma.sql`SELECT boundary AS g FROM geographic_areas WHERE id = ${districtId}::uuid AND area_type = 'district' AND boundary IS NOT NULL`
    : Prisma.sql`SELECT ST_Union(boundary) AS g FROM geographic_areas WHERE area_type = 'district' AND boundary IS NOT NULL`;
}

@Injectable()
export class CoverageRepository {
  constructor(private readonly prisma: PrismaService) {}

  async districtName(districtId: string): Promise<string | null> {
    const row = await this.prisma.geographicArea.findFirst({
      where: { id: districtId, areaType: 'district' },
      select: { name: true },
    });
    return row?.name ?? null;
  }

  async counts(versions: DatasetVersions, competitorCategories: string[] | null, districtId?: string): Promise<AreaCounts> {
    const area = areaGeometry(districtId);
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
