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
let AreaRepository = class AreaRepository {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async khanAt(versionId, at) {
        const rows = await this.prisma.$queryRaw `
      SELECT code, name FROM geographic_areas
       WHERE source_dataset_version_id = ${versionId}::uuid AND area_type = 'district'
         AND ST_Covers(boundary, ST_SetSRID(ST_MakePoint(${at.lng}::float8, ${at.lat}::float8), 4326))
       LIMIT 1`;
        return rows[0] ?? null;
    }
    async bounds(versionId) {
        const rows = await this.prisma.$queryRaw `
      SELECT ST_XMin(e)::float8 AS west, ST_YMin(e)::float8 AS south, ST_XMax(e)::float8 AS east, ST_YMax(e)::float8 AS north
        FROM (SELECT ST_Extent(boundary) AS e FROM geographic_areas
               WHERE source_dataset_version_id = ${versionId}::uuid AND area_type = 'district') x`;
        const r = rows[0];
        if (!r || r.west === null || r.south === null || r.east === null || r.north === null)
            return null;
        return { west: r.west, south: r.south, east: r.east, north: r.north };
    }
};
AreaRepository = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [PrismaService])
], AreaRepository);
export { AreaRepository };
//# sourceMappingURL=area.repository.js.map