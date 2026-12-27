import { Controller, Get, Param, Query } from '@nestjs/common';
import { z } from 'zod';
import { RateLimit } from '../common/rate-limit.guard.js';
import { ApiError } from '../common/api-error.js';
import { parseOrThrow } from '../common/zod.js';
import { DatasetRepository } from '../spatial/dataset.repository.js';
import { DATASET } from '../spatial/datasets.js';
import { BusinessTypesService } from './business-types.service.js';
import { LayersRepository, type BBox } from './layers.repository.js';

const LAYERS = ['pois', 'competitors', 'khans', 'sangkats', 'popgrid', 'roads', 'streets'] as const;
const SANGKAT_POPULATION_NOTE = 'Population per sangkat is a model estimate (WorldPop 2020), not a census count.';
const STREETS_NOTE = 'Small streets are shown on the map only. They are never used in a score.';
const MAX_SPAN_DEGREES = 1;
const MAX_LIMIT = 5000;

const querySchema = z.object({
  bbox: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(MAX_LIMIT).default(2000),
  subcategories: z.string().max(500).optional(),
  businessType: z.string().max(100).optional(),
});

function parseBBox(raw: string | undefined): BBox {
  if (!raw) throw new ApiError(422, 'bbox_required', 'This layer needs bbox=minLng,minLat,maxLng,maxLat.');
  const parts = raw.split(',').map(Number);
  const [west, south, east, north] = parts;
  const valid =
    parts.length === 4 &&
    parts.every(Number.isFinite) &&
    west >= -180 && east <= 180 && south >= -90 && north <= 90 &&
    west < east && south < north;
  if (!valid) throw new ApiError(422, 'bbox_invalid', 'bbox must be minLng,minLat,maxLng,maxLat in degrees.');
  if (east - west > MAX_SPAN_DEGREES || north - south > MAX_SPAN_DEGREES) {
    throw new ApiError(422, 'bbox_too_large', `bbox may span at most ${MAX_SPAN_DEGREES} degree.`);
  }
  return { west, south, east, north };
}

@Controller('layers')
export class LayersController {
  constructor(
    private readonly layers: LayersRepository,
    private readonly datasets: DatasetRepository,
    private readonly types: BusinessTypesService,
  ) {}

  @Get(':name')
  @RateLimit('layers')
  async get(@Param('name') name: string, @Query() rawQuery: Record<string, unknown>) {
    if (!(LAYERS as readonly string[]).includes(name)) {
      throw new ApiError(404, 'layer_not_found', `Unknown layer "${name}". Available: ${LAYERS.join(', ')}.`);
    }
    const query = parseOrThrow(querySchema, rawQuery);
    const current = await this.datasets.current();
    const need = (key: string) => {
      const d = current.get(key);
      if (!d) throw new ApiError(503, 'dataset_unavailable', `The ${key} dataset is not loaded.`);
      return d;
    };

    let features: unknown[];
    let dataset: string;
    switch (name) {
      case 'khans':
        dataset = DATASET.khans;
        features = await this.layers.khans(need(dataset).id);
        break;
      case 'sangkats':
        dataset = DATASET.sangkats;
        features = await this.layers.sangkats(need(dataset).id);
        break;
      case 'popgrid':
        dataset = DATASET.population;
        features = await this.layers.popgrid(need(dataset).id, parseBBox(query.bbox), query.limit);
        break;
      case 'roads':
        dataset = DATASET.roads;
        features = await this.layers.roads(need(dataset).id, parseBBox(query.bbox), query.limit);
        break;
      case 'streets':
        dataset = DATASET.streets;
        features = await this.layers.roads(need(dataset).id, parseBBox(query.bbox), query.limit);
        break;
      case 'competitors': {
        if (!query.businessType) throw new ApiError(422, 'business_type_required', 'The competitors layer needs businessType=<id>.');
        const type = await this.types.resolve(query.businessType);
        dataset = DATASET.places;
        features = await this.layers.pois(need(dataset).id, parseBBox(query.bbox), type.competitorCategories, query.limit);
        break;
      }
      default: {
        dataset = DATASET.places;
        const subs = query.subcategories ? query.subcategories.split(',').map((s) => s.trim()).filter(Boolean) : null;
        features = await this.layers.pois(need(dataset).id, parseBBox(query.bbox), subs, query.limit);
      }
    }

    const info = current.get(dataset)!;
    return {
      type: 'FeatureCollection',
      features,
      meta: {
        layer: name,
        count: features.length,
        truncated: features.length >= query.limit,
        class: 'open',
        source: info.sourceName,
        licence: info.licenseName,
        version: info.versionLabel,
        retrievedAt: info.retrievedAt.toISOString().slice(0, 10),
        ...(name === 'sangkats' ? { populationNote: SANGKAT_POPULATION_NOTE } : {}),
        ...(name === 'streets' ? { displayOnly: true, note: STREETS_NOTE } : {}),
      },
    };
  }
}
