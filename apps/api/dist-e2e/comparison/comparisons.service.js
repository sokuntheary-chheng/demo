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
import { randomUUID } from 'node:crypto';
import { analysisIdSchema, createComparisonSchema, createMyComparisonSchema, previewComparisonSchema, updateMyComparisonSchema, } from '@where2open/contracts';
import { EntitlementService } from '../billing/entitlement.service.js';
import { GuestWorkspaceService } from '../analysis/guest-workspace.service.js';
import { ApiError } from '../common/api-error.js';
import { parseOrThrow } from '../common/zod.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { checkCompatible, compareAnalyses } from './compare.js';
let ComparisonsService = class ComparisonsService {
    workspace;
    prisma;
    entitlements;
    constructor(workspace, prisma, entitlements) {
        this.workspace = workspace;
        this.prisma = prisma;
        this.entitlements = entitlements;
    }
    async create(body) {
        const req = parseOrThrow(createComparisonSchema, body);
        const stored = await this.workspace.findMany(req.analysisIds);
        const found = new Set(stored.map((s) => s.result.id));
        const missing = req.analysisIds.filter((id) => !found.has(id));
        if (missing.length)
            throw new ApiError(404, 'analysis_not_found', 'Some analyses were not found.', { missing });
        const ordered = req.analysisIds.map((id) => stored.find((s) => s.result.id === id));
        const analyses = ordered.map((s) => s.result);
        const compat = checkCompatible(analyses);
        if (!compat.ok)
            throw new ApiError(422, compat.code, compat.message);
        const body_ = compareAnalyses(analyses);
        const result = {
            id: randomUUID(),
            createdAt: new Date().toISOString(),
            name: req.name ?? null,
            ...body_,
        };
        const anchor = ordered[0];
        const candidateOf = new Map(ordered.map((s) => [s.result.id, s.candidateLocationId]));
        await this.prisma.locationComparison.create({
            data: {
                id: result.id,
                projectId: anchor.projectId,
                userId: anchor.userId,
                businessProfileId: anchor.businessProfileId,
                name: result.name,
                comparisonContext: result,
                items: {
                    create: result.items.map((item) => ({
                        candidateLocationId: candidateOf.get(item.analysisId),
                        locationAnalysisId: item.analysisId,
                        displayOrder: item.rank,
                    })),
                },
            },
        });
        return result;
    }
    async get(id) {
        const parsed = parseOrThrow(analysisIdSchema, id);
        const row = await this.prisma.locationComparison.findFirst({
            where: { id: parsed, items: { none: { analysis: { analysisRunId: { not: null } } } } },
            select: { comparisonContext: true },
        });
        if (!row)
            throw new ApiError(404, 'comparison_not_found', 'No comparison with that id.');
        return row.comparisonContext;
    }
    async loadOwned(userId, ids) {
        await this.entitlements.assertCompareLimit(userId, ids.length);
        const stored = await this.workspace.findManyForUser(ids, userId);
        const found = new Set(stored.map((s) => s.result.id));
        const missing = ids.filter((id) => !found.has(id));
        if (missing.length)
            throw new ApiError(404, 'analysis_not_found', 'Some analyses were not found.', { missing });
        const ordered = ids.map((id) => stored.find((s) => s.result.id === id));
        const analyses = ordered.map((s) => s.result);
        const compat = checkCompatible(analyses);
        if (!compat.ok)
            throw new ApiError(422, compat.code, compat.message);
        return { ordered, body: compareAnalyses(analyses) };
    }
    async previewForUser(userId, body) {
        const req = parseOrThrow(previewComparisonSchema, body);
        const { body: compared } = await this.loadOwned(userId, req.analysisIds);
        return { id: '', createdAt: new Date().toISOString(), name: null, preferredAnalysisId: null, ...compared };
    }
    async createForUser(userId, body) {
        const req = parseOrThrow(createMyComparisonSchema, body);
        const { ordered, body: compared } = await this.loadOwned(userId, req.analysisIds);
        const result = {
            id: randomUUID(),
            createdAt: new Date().toISOString(),
            name: req.name ?? null,
            preferredAnalysisId: req.preferredAnalysisId ?? null,
            ...compared,
        };
        const anchor = ordered[0];
        const candidateOf = new Map(ordered.map((s) => [s.result.id, s.candidateLocationId]));
        await this.prisma.locationComparison.create({
            data: {
                id: result.id,
                projectId: anchor.projectId,
                userId,
                businessProfileId: anchor.businessProfileId,
                name: result.name,
                comparisonContext: result,
                items: {
                    create: result.items.map((item) => ({
                        candidateLocationId: candidateOf.get(item.analysisId),
                        locationAnalysisId: item.analysisId,
                        displayOrder: item.rank,
                    })),
                },
            },
        });
        return result;
    }
    async listForUser(userId) {
        const rows = await this.prisma.locationComparison.findMany({
            where: { userId, items: { some: { analysis: { analysisRunId: { not: null } } } } },
            orderBy: { createdAt: 'desc' },
            take: 50,
            select: { id: true, name: true, createdAt: true, comparisonContext: true },
        });
        return rows.map((r) => {
            const ctx = r.comparisonContext;
            return {
                id: r.id,
                name: r.name,
                createdAt: r.createdAt.toISOString(),
                preferredAnalysisId: ctx.preferredAnalysisId ?? null,
                siteCount: ctx.items.length,
                scores: ctx.items.map((i) => i.total),
            };
        });
    }
    async getForUser(userId, id) {
        const parsed = parseOrThrow(analysisIdSchema, id);
        const row = await this.prisma.locationComparison.findFirst({ where: { id: parsed, userId }, select: { comparisonContext: true, name: true } });
        if (!row)
            throw new ApiError(404, 'comparison_not_found', 'No comparison with that id.');
        return { ...row.comparisonContext, name: row.name };
    }
    async updateForUser(userId, id, body) {
        const parsed = parseOrThrow(analysisIdSchema, id);
        const patch = parseOrThrow(updateMyComparisonSchema, body);
        const current = await this.getForUser(userId, parsed);
        if (patch.preferredAnalysisId && !current.items.some((i) => i.analysisId === patch.preferredAnalysisId)) {
            throw new ApiError(422, 'preferred_not_compared', 'The preferred site must be one of the compared sites.');
        }
        const next = {
            ...current,
            ...(patch.name !== undefined ? { name: patch.name } : {}),
            ...(patch.preferredAnalysisId !== undefined ? { preferredAnalysisId: patch.preferredAnalysisId } : {}),
        };
        await this.prisma.locationComparison.updateMany({
            where: { id: parsed, userId },
            data: { name: next.name, comparisonContext: next },
        });
        return next;
    }
    async removeForUser(userId, id) {
        const parsed = parseOrThrow(analysisIdSchema, id);
        const result = await this.prisma.locationComparison.deleteMany({ where: { id: parsed, userId } });
        if (result.count === 0)
            throw new ApiError(404, 'comparison_not_found', 'No comparison with that id.');
    }
};
ComparisonsService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [GuestWorkspaceService,
        PrismaService,
        EntitlementService])
], ComparisonsService);
export { ComparisonsService };
//# sourceMappingURL=comparisons.service.js.map