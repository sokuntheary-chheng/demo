import { Controller, Get } from '@nestjs/common';
import { DatasetRepository } from '../spatial/dataset.repository.js';

@Controller('datasets')
export class DatasetsController {
  constructor(private readonly datasets: DatasetRepository) {}

  @Get()
  async list() {
    const current = await this.datasets.current();
    return {
      items: [...current.values()].map((d) => ({
        dataset: d.name,
        source: d.sourceName,
        version: d.versionLabel,
        licence: d.licenseName,
        retrievedAt: d.retrievedAt.toISOString().slice(0, 10),
        mode: d.dataMode,
        class: 'open',
        referenceYear: d.referenceYear,
        rowCount: d.rowCount,
        limitations: d.limitations,
      })),
    };
  }
}
