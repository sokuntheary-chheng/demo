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
import { PrismaService } from '../prisma/prisma.service.js';
let LayersRepository = class LayersRepository {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async searchPlaces(versionId, text, limit) {
        const escaped = text.replace(/[\\%_]/g, (c) => `\\${c}`);
        const contains = `%${escaped}%`;
        const starts = `${escaped}%`;
        return this.prisma.$queryRaw `
      SELECT name, category, subcategory, ST_X(location::geometry) AS lng, ST_Y(location::geometry) AS lat
        FROM points_of_interest
       WHERE dataset_version_id = ${versionId}::uuid
         AND is_active AND name IS NOT NULL AND location IS NOT NULL
         AND name ILIKE ${contains}
       ORDER BY (name ILIKE ${starts}) DESC, length(name), name
       LIMIT ${limit}::int`;
    }
    async pois(versionId, bbox, subcategories, limit) {
        const rows = await this.prisma.$queryRaw `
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
    async khans(versionId) {
        const rows = await this.prisma.$queryRaw `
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
    async sangkats(versionId) {
        const rows = await this.prisma.$queryRaw `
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
    async popgrid(versionId, bbox, limit) {
        const rows = await this.prisma.$queryRaw `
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
    async roads(versionId, bbox, limit) {
        const rows = await this.prisma.$queryRaw `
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
};
LayersRepository = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [PrismaService])
], LayersRepository);
export { LayersRepository };
//# sourceMappingURL=layers.repository.js.map