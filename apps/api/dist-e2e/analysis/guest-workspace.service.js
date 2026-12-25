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
import { ConfigService } from '@nestjs/config';
import { ApiError } from '../common/api-error.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { FACTOR_KEYS } from '@where2open/scoring';
export const DEMO_LABEL_PREFIX = 'Demo candidate:';
const WORKSPACE_NAME = 'Guest research';
const SEARCH_NAME = 'Point analyses';
let GuestWorkspaceService = class GuestWorkspaceService {
    prisma;
    demoEmail;
    constructor(prisma, config) {
        this.prisma = prisma;
        this.demoEmail = config.get('DEMO_USER_EMAIL') ?? 'demo@where2open.local';
    }
    async save({ result, type, evidence, datasetVersionIds, request }) {
        const user = await this.prisma.user.findUnique({ where: { email: this.demoEmail }, select: { id: true } });
        if (!user)
            throw new ApiError(503, 'demo_user_missing', 'The demo user is missing. Run the database seed.');
        await this.prisma.$transaction(async (tx) => {
            const profile = (await tx.businessProfile.findFirst({
                where: { userId: user.id, categoryId: type.categoryId, name: WORKSPACE_NAME, deletedAt: null },
                select: { id: true },
            })) ??
                (await tx.businessProfile.create({
                    data: { userId: user.id, categoryId: type.categoryId, name: WORKSPACE_NAME },
                    select: { id: true },
                }));
            const project = (await tx.researchProject.findFirst({
                where: { userId: user.id, businessProfileId: profile.id, name: WORKSPACE_NAME, deletedAt: null },
                select: { id: true },
            })) ??
                (await tx.researchProject.create({
                    data: { userId: user.id, businessProfileId: profile.id, name: WORKSPACE_NAME },
                    select: { id: true },
                }));
            const search = (await tx.discoverySearch.findFirst({
                where: { projectId: project.id, searchName: SEARCH_NAME },
                select: { id: true },
            })) ??
                (await tx.discoverySearch.create({
                    data: {
                        projectId: project.id,
                        userId: user.id,
                        businessProfileId: profile.id,
                        searchName: SEARCH_NAME,
                        radiusM: result.radiusM,
                        status: 'completed',
                    },
                    select: { id: true },
                }));
            await this.insertAnalysis(tx, search.id, { result, type, evidence, datasetVersionIds, request });
        });
    }
    async insertAnalysis(tx, searchId, { result, type, evidence, datasetVersionIds, request }, run) {
        const candidate = await tx.$queryRaw `
        INSERT INTO candidate_locations (discovery_search_id, label, location, generation_method)
        VALUES (${searchId}::uuid,
                ${result.label}::text,
                ST_SetSRID(ST_MakePoint(${result.location.lng}::float8, ${result.location.lat}::float8), 4326)::geography,
                'manual'::"GenerationMethod")
        RETURNING id::text AS id`;
        const factorRows = FACTOR_KEYS.map((key) => {
            const f = result.factors[key];
            return {
                scoringFactorId: type.factorIds[key],
                rawValue: typeof f.raw === 'number' ? f.raw : null,
                normalizedScore: f.score,
                weightUsed: f.effectiveWeight,
                weightedContribution: f.score === null ? null : f.effectiveWeight * f.score,
                dataStatus: f.status === 'ok' ? 'available' : 'missing',
                calculationDetails: { raw: f.raw, flags: f.flags, missingReason: f.missingReason },
            };
        });
        await tx.locationAnalysis.create({
            data: {
                id: result.id,
                candidateLocationId: candidate[0].id,
                discoverySearchId: searchId,
                ...(run ? { analysisRunId: run.analysisRunId, rank: run.rank } : {}),
                scoringConfigId: type.scoringConfigId,
                analysisRadiusM: result.radiusM,
                overallScore: result.total,
                confidenceLevel: result.confidence,
                analysisStatus: 'completed',
                analysisMethodVersion: result.modelVersion,
                strengths: FACTOR_KEYS.filter((k) => (result.factors[k].score ?? 0) >= 65),
                risks: FACTOR_KEYS.filter((k) => result.factors[k].score !== null && result.factors[k].score < 45),
                limitations: result.warnings.map((w) => w.message),
                inputSnapshot: { request, evidence, weights: result.weights, result },
                completedAt: new Date(),
                factors: { create: factorRows },
                datasetReferences: {
                    create: datasetVersionIds.map((d) => ({ datasetVersionId: d.id, usageDescription: d.usage })),
                },
            },
        });
    }
    async saveForRun(args, owner) {
        await this.prisma.$transaction((tx) => this.insertAnalysis(tx, owner.searchId, args, { analysisRunId: owner.runId, rank: owner.rank }));
    }
    async findForUser(id, userId) {
        const row = await this.prisma.locationAnalysis.findFirst({ where: { id, run: { userId } }, select: { inputSnapshot: true } });
        const snapshot = row?.inputSnapshot;
        return snapshot?.result ?? null;
    }
    async deleteRunOutputs(runId, searchId) {
        await this.prisma.$transaction(async (tx) => {
            await tx.locationAnalysis.deleteMany({ where: { analysisRunId: runId } });
            if (searchId)
                await tx.candidateLocation.deleteMany({ where: { discoverySearchId: searchId } });
        });
    }
    async find(id) {
        const row = await this.prisma.locationAnalysis.findFirst({ where: { id, analysisRunId: null }, select: { inputSnapshot: true } });
        const snapshot = row?.inputSnapshot;
        return snapshot?.result ?? null;
    }
    async listDemo() {
        const rows = await this.prisma.locationAnalysis.findMany({
            where: { candidate: { label: { startsWith: DEMO_LABEL_PREFIX } } },
            select: { inputSnapshot: true, candidate: { select: { label: true } } },
        });
        return rows
            .flatMap((r) => {
            const result = r.inputSnapshot?.result;
            return result ? [{ label: r.candidate.label ?? '', result }] : [];
        })
            .sort((a, b) => a.label.localeCompare(b.label))
            .map((r) => r.result);
    }
    async deleteDemo() {
        return this.prisma.$transaction(async (tx) => {
            const rows = await tx.locationAnalysis.findMany({
                where: { candidate: { label: { startsWith: DEMO_LABEL_PREFIX } } },
                select: { id: true, candidateLocationId: true },
            });
            const analysisIds = rows.map((r) => r.id);
            const items = await tx.comparisonItem.findMany({ where: { locationAnalysisId: { in: analysisIds } }, select: { comparisonId: true } });
            const comparisonIds = [...new Set(items.map((i) => i.comparisonId))];
            await tx.locationComparison.deleteMany({ where: { id: { in: comparisonIds } } });
            await tx.locationAnalysis.deleteMany({ where: { id: { in: analysisIds } } });
            await tx.candidateLocation.deleteMany({ where: { id: { in: rows.map((r) => r.candidateLocationId) } } });
            return { analyses: analysisIds.length, comparisons: comparisonIds.length };
        });
    }
    async findManyForUser(ids, userId) {
        const rows = await this.prisma.locationAnalysis.findMany({
            where: { id: { in: ids }, run: { userId } },
            select: {
                id: true,
                candidateLocationId: true,
                inputSnapshot: true,
                search: { select: { projectId: true, userId: true, businessProfileId: true } },
            },
        });
        return rows.flatMap((r) => {
            const result = r.inputSnapshot?.result;
            return result
                ? [{ result, candidateLocationId: r.candidateLocationId, projectId: r.search.projectId, userId: r.search.userId, businessProfileId: r.search.businessProfileId }]
                : [];
        });
    }
    async findMany(ids) {
        const rows = await this.prisma.locationAnalysis.findMany({
            where: { id: { in: ids }, analysisRunId: null },
            select: {
                id: true,
                candidateLocationId: true,
                inputSnapshot: true,
                search: { select: { projectId: true, userId: true, businessProfileId: true } },
            },
        });
        return rows.flatMap((r) => {
            const result = r.inputSnapshot?.result;
            return result
                ? [{ result, candidateLocationId: r.candidateLocationId, projectId: r.search.projectId, userId: r.search.userId, businessProfileId: r.search.businessProfileId }]
                : [];
        });
    }
};
GuestWorkspaceService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [PrismaService,
        ConfigService])
], GuestWorkspaceService);
export { GuestWorkspaceService };
//# sourceMappingURL=guest-workspace.service.js.map