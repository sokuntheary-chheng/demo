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
import { DEFAULT_WEIGHTS, FACTOR_KEYS, MODEL_VERSION, validateWeights } from '@where2open/scoring';
import { ApiError } from '../common/api-error.js';
import { PrismaService } from '../prisma/prisma.service.js';
let BusinessTypesService = class BusinessTypesService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async listActive() {
        const rows = await this.prisma.businessCategory.findMany({
            where: { isActive: true },
            orderBy: [{ isTuned: 'desc' }, { name: 'asc' }],
            select: { slug: true },
        });
        const resolved = await Promise.all(rows.map((r) => this.resolve(r.slug)));
        return resolved.map(({ categoryId: _c, scoringConfigId: _s, factorIds: _f, ...view }) => view);
    }
    async resolve(slug) {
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
        if (!category)
            throw new ApiError(404, 'business_type_not_found', `Unknown business type "${slug}".`);
        if (!category.isActive) {
            throw new ApiError(422, 'business_type_inactive', `"${category.name}" is not available yet.`);
        }
        const config = category.scoringConfigs[0];
        if (!config)
            throw new ApiError(500, 'scoring_config_missing', 'This business type has no scoring configuration.');
        const weights = { ...DEFAULT_WEIGHTS };
        const factorIds = {};
        for (const key of FACTOR_KEYS) {
            const factor = config.factors.find((f) => f.factorCode === key);
            if (!factor)
                throw new ApiError(500, 'scoring_config_invalid', `Scoring config lacks factor ${key}.`);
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
};
BusinessTypesService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [PrismaService])
], BusinessTypesService);
export { BusinessTypesService };
//# sourceMappingURL=business-types.service.js.map