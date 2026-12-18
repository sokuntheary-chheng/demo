import { Injectable } from '@nestjs/common';
import { DEFAULT_WEIGHTS, FACTOR_KEYS, MODEL_VERSION, validateWeights, type FactorKey, type Weights } from '@where2open/scoring';
import { ApiError } from '../common/api-error.js';
import { PrismaService } from '../prisma/prisma.service.js';

export interface BusinessTypeView {
  id: string;
  name: string;
  parentCategory: string | null;
  competitorCategories: string[];
  driverCategories: string[];
  customerSegments: string[];
  isTuned: boolean;
  modelVersion: string;
  weights: Weights;
}

export interface ResolvedBusinessType extends BusinessTypeView {
  categoryId: string;
  scoringConfigId: string;
  factorIds: Record<FactorKey, string>;
}

@Injectable()
export class BusinessTypesService {
  constructor(private readonly prisma: PrismaService) {}

  async listActive(): Promise<BusinessTypeView[]> {
    const rows = await this.prisma.businessCategory.findMany({
      where: { isActive: true },
      orderBy: [{ isTuned: 'desc' }, { name: 'asc' }],
      select: { slug: true },
    });
    const resolved = await Promise.all(rows.map((r) => this.resolve(r.slug)));
    return resolved.map(({ categoryId: _c, scoringConfigId: _s, factorIds: _f, ...view }) => view);
  }

  async resolve(slug: string): Promise<ResolvedBusinessType> {
    const category = await this.prisma.businessCategory.findUnique({
      where: { slug },
      include: {
        scoringConfigs: {
          where: { isSystem: true, isActive: true },
          orderBy: { version: 'desc' },
          take: 1,
          include: { factors: true },
        },
      },
    });
    if (!category) throw new ApiError(404, 'business_type_not_found', `Unknown business type "${slug}".`);
    if (!category.isActive) {
      throw new ApiError(422, 'business_type_inactive', `"${category.name}" is not available yet.`);
    }
    const config = category.scoringConfigs[0];
    if (!config) throw new ApiError(500, 'scoring_config_missing', 'This business type has no scoring configuration.');

    const weights = { ...DEFAULT_WEIGHTS } as Weights;
    const factorIds = {} as Record<FactorKey, string>;
    for (const key of FACTOR_KEYS) {
      const factor = config.factors.find((f) => f.factorCode === key);
      if (!factor) throw new ApiError(500, 'scoring_config_invalid', `Scoring config lacks factor ${key}.`);
      weights[key] = factor.weight;
      factorIds[key] = factor.id;
    }
    if (validateWeights(weights).length) {
      throw new ApiError(500, 'scoring_config_invalid', 'Stored scoring weights are invalid.');
    }

    return {
      id: category.slug,
      name: category.name,
      parentCategory: category.parentCategory,
      competitorCategories: category.competitorCategories,
      driverCategories: category.driverCategories,
      customerSegments: category.customerSegments,
      isTuned: category.isTuned,
      modelVersion: config.modelVersion || MODEL_VERSION,
      weights,
      categoryId: category.id,
      scoringConfigId: config.id,
      factorIds,
    };
  }
}
