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
let DatasetRepository = class DatasetRepository {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async current() {
        const rows = await this.prisma.$queryRaw `
      SELECT DISTINCT ON (v.dataset_name)
             v.id::text AS id, v.dataset_name, s.name AS source_name, v.version_label, v.data_mode::text AS data_mode,
             v.license_name, v.retrieved_at, v.reference_year, v.limitations, v.metadata,
             j.records_inserted::int AS row_count
        FROM dataset_versions v
        JOIN data_sources s ON s.id = v.data_source_id
        JOIN import_jobs j ON j.dataset_version_id = v.id AND j.status = 'completed'
       ORDER BY v.dataset_name, v.retrieved_at DESC, j.completed_at DESC`;
        return new Map(rows.map((r) => [
            r.dataset_name,
            {
                id: r.id,
                name: r.dataset_name,
                sourceName: r.source_name,
                versionLabel: r.version_label,
                dataMode: r.data_mode,
                licenseName: r.license_name,
                retrievedAt: r.retrieved_at,
                referenceYear: r.reference_year,
                limitations: r.limitations,
                rowCount: r.row_count,
                metadata: r.metadata ?? {},
            },
        ]));
    }
};
DatasetRepository = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [PrismaService])
], DatasetRepository);
export { DatasetRepository };
//# sourceMappingURL=dataset.repository.js.map