import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { DatasetInfo } from './datasets.js';

interface Row {
  id: string;
  dataset_name: string;
  source_name: string;
  version_label: string | null;
  data_mode: string;
  license_name: string | null;
  retrieved_at: Date;
  reference_year: number | null;
  limitations: string | null;
  metadata: Record<string, unknown>;
  row_count: number;
}

@Injectable()
export class DatasetRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Latest completed version of each dataset, keyed by dataset name. */
  async current(): Promise<Map<string, DatasetInfo>> {
    const rows = await this.prisma.$queryRaw<Row[]>`
      SELECT DISTINCT ON (v.dataset_name)
             v.id::text AS id, v.dataset_name, s.name AS source_name, v.version_label, v.data_mode::text AS data_mode,
             v.license_name, v.retrieved_at, v.reference_year, v.limitations, v.metadata,
             j.records_inserted::int AS row_count
        FROM dataset_versions v
        JOIN data_sources s ON s.id = v.data_source_id
        JOIN import_jobs j ON j.dataset_version_id = v.id AND j.status = 'completed'
       ORDER BY v.dataset_name, v.retrieved_at DESC, j.completed_at DESC`;
    return new Map(
      rows.map((r) => [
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
      ]),
    );
  }
}
