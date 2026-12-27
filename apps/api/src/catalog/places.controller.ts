import { Controller, Get, Query } from '@nestjs/common';
import { z } from 'zod';
import { RateLimit } from '../common/rate-limit.guard.js';
import { ApiError } from '../common/api-error.js';
import { parseOrThrow } from '../common/zod.js';
import { DatasetRepository } from '../spatial/dataset.repository.js';
import { DATASET } from '../spatial/datasets.js';
import { LayersRepository } from './layers.repository.js';

const querySchema = z.object({
  q: z.string().trim().min(2).max(80),
  limit: z.coerce.number().int().min(1).max(10).default(8),
});

/** Finds mapped places by name, so a map can jump to one. It only reads the open places dataset. */
@Controller('places')
export class PlacesController {
  constructor(
    private readonly layers: LayersRepository,
    private readonly datasets: DatasetRepository,
  ) {}

  @Get('search')
  @RateLimit('search')
  async search(@Query() rawQuery: Record<string, unknown>) {
    const query = parseOrThrow(querySchema, rawQuery);
    const info = (await this.datasets.current()).get(DATASET.places);
    if (!info) throw new ApiError(503, 'dataset_unavailable', `The ${DATASET.places} dataset is not loaded.`);
    const items = await this.layers.searchPlaces(info.id, query.q, query.limit);
    return {
      items,
      meta: {
        class: 'open',
        source: info.sourceName,
        licence: info.licenseName,
        version: info.versionLabel,
        retrievedAt: info.retrievedAt.toISOString().slice(0, 10),
      },
    };
  }
}
