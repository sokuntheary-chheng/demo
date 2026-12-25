import { Injectable } from '@nestjs/common';
import { areaSelection, type CoverageView } from '@where2open/contracts';
import { ApiError } from '../common/api-error.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { DATASET } from '../spatial/datasets.js';
import { DatasetRepository } from '../spatial/dataset.repository.js';
import { checkSelection } from './area-selection.js';
import { CoverageRepository } from './coverage.repository.js';
import { classify, type CoverageMeta } from './coverage.rules.js';

const KEY_TO_DATASET: Record<'places' | 'roads' | 'population' | 'water', string> = {
  places: DATASET.places,
  roads: DATASET.roads,
  population: DATASET.population,
  water: DATASET.water,
};

@Injectable()
export class CoverageService {
  constructor(
    private readonly repo: CoverageRepository,
    private readonly datasets: DatasetRepository,
    private readonly prisma: PrismaService,
  ) {}

  async coverage(
    query: { districtId?: string; districtIds?: string[]; sangkatPcodes?: string[]; businessTypeId?: string },
    now = new Date(),
  ): Promise<CoverageView> {
    const selection = areaSelection(query);
    const names = await checkSelection(this.prisma, selection);
    const areaName = names.length ? names.join(', ') : 'Phnom Penh';

    let competitorCategories: string[] | null = null;
    if (query.businessTypeId) {
      const type = await this.prisma.businessCategory.findUnique({
        where: { slug: query.businessTypeId },
        select: { competitorCategories: true },
      });
      if (!type) throw new ApiError(404, 'business_type_not_found', `Unknown business type "${query.businessTypeId}".`);
      competitorCategories = type.competitorCategories;
    }

    const current = await this.datasets.current();
    const versions = {
      places: current.get(DATASET.places)?.id ?? null,
      roads: current.get(DATASET.roads)?.id ?? null,
      population: current.get(DATASET.population)?.id ?? null,
      water: current.get(DATASET.water)?.id ?? null,
    };
    const counts = await this.repo.counts(versions, competitorCategories, selection);

    const meta: CoverageMeta = {};
    for (const key of Object.keys(KEY_TO_DATASET) as Array<keyof typeof KEY_TO_DATASET>) {
      const info = current.get(KEY_TO_DATASET[key]);
      if (info) meta[key] = { retrievedAt: info.retrievedAt, licence: info.licenseName };
    }
    if (meta.places) meta.competitors = meta.places;

    const result = classify(
      {
        places: counts.places,
        roadsKm: counts.roadsKm,
        population: counts.population,
        waterBodies: counts.waterBodies,
        competitors: counts.competitors,
      },
      meta,
      now,
    );
    return {
      area: { id: selection.districtIds.length === 1 ? selection.districtIds[0] : null, name: areaName, areaKm2: Math.round(counts.areaKm2 * 10) / 10 },
      ...result,
    };
  }
}
