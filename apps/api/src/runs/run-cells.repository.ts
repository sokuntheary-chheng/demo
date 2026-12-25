import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class RunCellsRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Writes each cell's khan and sangkat in one statement. The khan comes from the same outline an analysis uses; the
   * sangkat comes from its own boundary source, so near an edge the two can disagree (D-68).
   */
  async tag(runId: string, khanVersionId: string, sangkatVersionId: string | null): Promise<void> {
    await this.prisma.$executeRaw`
      UPDATE run_cells c
         SET khan_code = (
               SELECT a.code FROM geographic_areas a
                WHERE a.source_dataset_version_id = ${khanVersionId}::uuid AND a.area_type = 'district'
                  AND ST_Covers(a.boundary, ST_SetSRID(ST_MakePoint(c.lng, c.lat), 4326))
                ORDER BY a.code LIMIT 1),
             sangkat_pcode = (
               SELECT s.pcode FROM sangkats s
                WHERE s.dataset_version_id = ${sangkatVersionId}::uuid
                  AND ST_Covers(s.boundary, ST_SetSRID(ST_MakePoint(c.lng, c.lat), 4326))
                ORDER BY s.pcode LIMIT 1)
       WHERE c.run_id = ${runId}::uuid`;
  }
}
