var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { areaSelection } from '@where2open/contracts';
import { checkSelection } from '../coverage/area-selection.js';
import { Injectable } from '@nestjs/common';
import { COMING_SOON_CITIES, MAX_DRAFTS, } from '@where2open/contracts';
import { FACTOR_KEYS } from '@where2open/scoring';
import { factorLists } from './existing.js';
import { EntitlementService } from '../billing/entitlement.service.js';
import { AreaRepository } from '../spatial/area.repository.js';
import { DatasetRepository } from '../spatial/dataset.repository.js';
import { DATASET } from '../spatial/datasets.js';
import { ApiError } from '../common/api-error.js';
import { PrismaService } from '../prisma/prisma.service.js';
const runInclude = { business: { include: { category: { select: { slug: true, name: true } } } } };
function toView(row) {
    return {
        id: row.id,
        name: row.name,
        kind: row.kind,
        status: row.status,
        step: row.step,
        businessId: row.businessProfileId,
        businessTypeId: row.business.category.slug,
        businessTypeName: row.business.category.name,
        inputs: row.inputs,
        bestScore: row.bestScore,
        stage: row.stage,
        progress: row.progress,
        errorCode: row.status === 'failed' ? row.errorMessage : null,
        summary: row.summary,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
        startedAt: row.startedAt?.toISOString() ?? null,
        completedAt: row.completedAt?.toISOString() ?? null,
    };
}
const notFound = () => new ApiError(404, 'run_not_found', 'Analysis not found.');
let RunsService = class RunsService {
    prisma;
    entitlements;
    areaRepo;
    datasets;
    constructor(prisma, entitlements, areaRepo, datasets) {
        this.prisma = prisma;
        this.entitlements = entitlements;
        this.areaRepo = areaRepo;
        this.datasets = datasets;
    }
    async create(userId, input) {
        const category = await this.prisma.businessCategory.findUnique({ where: { slug: input.businessTypeId } });
        if (!category)
            throw new ApiError(404, 'business_type_not_found', `Unknown business type "${input.businessTypeId}".`);
        if (!category.isActive)
            throw new ApiError(422, 'business_type_inactive', `"${category.name}" is not available yet.`);
        const name = input.name?.trim() || `${category.name} analysis`;
        const description = input.description?.trim() || undefined;
        return this.prisma.$transaction(async (tx) => {
            await tx.$queryRaw `SELECT id FROM users WHERE id = ${userId}::uuid FOR UPDATE`;
            const drafts = await tx.analysisRun.count({ where: { userId, status: 'draft', deletedAt: null } });
            if (drafts >= MAX_DRAFTS) {
                throw new ApiError(403, 'draft_limit', `You can keep up to ${MAX_DRAFTS} drafts. Finish or delete one first.`);
            }
            let businessId = input.businessId;
            if (businessId) {
                const business = await tx.businessProfile.findFirst({ where: { id: businessId, userId, deletedAt: null } });
                if (!business)
                    throw new ApiError(404, 'business_not_found', 'Business not found.');
                if (business.categoryId !== category.id) {
                    throw new ApiError(422, 'business_type_mismatch', 'This business has a different type.');
                }
            }
            else {
                const created = await tx.businessProfile.create({
                    data: {
                        userId,
                        categoryId: category.id,
                        name,
                        ...(description ? { description } : {}),
                        ...(input.inputs?.existingLocation ? { locationPreferences: { existing: input.inputs.existingLocation } } : {}),
                    },
                    select: { id: true },
                });
                businessId = created.id;
            }
            const row = await tx.analysisRun.create({
                data: {
                    userId,
                    businessProfileId: businessId,
                    name,
                    kind: input.kind ?? 'search',
                    ...(input.inputs ? { inputs: input.inputs } : {}),
                },
                include: runInclude,
            });
            return toView(row);
        });
    }
    async get(userId, id) {
        const row = await this.prisma.analysisRun.findFirst({ where: { id, userId, deletedAt: null }, include: runInclude });
        if (!row)
            throw notFound();
        return toView(row);
    }
    async list(userId, query) {
        const orderBy = query.sort === 'name' ? { name: 'asc' } : query.sort === 'score' ? { bestScore: { sort: 'desc', nulls: 'last' } } : { updatedAt: 'desc' };
        const rows = await this.prisma.analysisRun.findMany({
            where: {
                userId,
                deletedAt: null,
                status: query.status ?? { not: 'archived' },
                ...(query.businessTypeId ? { business: { category: { slug: query.businessTypeId } } } : {}),
                ...(query.q ? { name: { contains: query.q, mode: 'insensitive' } } : {}),
            },
            include: runInclude,
            orderBy,
            take: 100,
        });
        return rows.map(toView);
    }
    async update(userId, id, patch) {
        return this.prisma.$transaction(async (tx) => {
            const row = await tx.analysisRun.findFirst({ where: { id, userId, deletedAt: null }, include: runInclude });
            if (!row)
                throw notFound();
            if (row.status !== 'draft')
                throw new ApiError(409, 'run_not_editable', 'Only a draft can be edited.');
            const merged = patch.inputs ? { ...row.inputs, ...patch.inputs } : undefined;
            if (patch.inputs?.area)
                await checkSelection(tx, areaSelection(patch.inputs.area));
            if (merged?.primaryCustomer && !merged.targetCustomers?.includes(merged.primaryCustomer)) {
                throw new ApiError(422, 'primary_customer_not_selected', 'The primary customer group must be one of the selected groups.');
            }
            if (patch.businessTypeId !== undefined)
                await this.changeType(tx, userId, row, patch.businessTypeId);
            await tx.analysisRun.update({
                where: { id },
                data: {
                    ...(patch.name !== undefined ? { name: patch.name } : {}),
                    ...(patch.step !== undefined ? { step: patch.step } : {}),
                    ...(merged ? { inputs: merged } : {}),
                },
            });
            const profile = {};
            if (patch.name !== undefined && (await tx.analysisRun.count({ where: { businessProfileId: row.businessProfileId, deletedAt: null } })) === 1) {
                profile.name = patch.name;
            }
            const profileId = (await tx.analysisRun.findUniqueOrThrow({ where: { id }, select: { businessProfileId: true } })).businessProfileId;
            if (patch.inputs?.targetCustomers)
                profile.targetCustomers = patch.inputs.targetCustomers;
            if (patch.inputs?.budget) {
                profile.budgetMin = patch.inputs.budget.min ?? null;
                profile.budgetMax = patch.inputs.budget.max ?? null;
                profile.currency = patch.inputs.budget.currency;
            }
            if (Object.keys(profile).length)
                await tx.businessProfile.update({ where: { id: profileId }, data: profile });
            return toView(await tx.analysisRun.findUniqueOrThrow({ where: { id }, include: runInclude }));
        });
    }
    async changeType(tx, userId, row, slug) {
        const category = await tx.businessCategory.findUnique({ where: { slug } });
        if (!category)
            throw new ApiError(404, 'business_type_not_found', `Unknown business type "${slug}".`);
        if (!category.isActive)
            throw new ApiError(422, 'business_type_inactive', `"${category.name}" is not available yet.`);
        const business = await tx.businessProfile.findUniqueOrThrow({ where: { id: row.businessProfileId } });
        if (business.categoryId === category.id)
            return;
        const others = await tx.analysisRun.count({ where: { businessProfileId: business.id, id: { not: row.id }, deletedAt: null } });
        if (others === 0) {
            await tx.businessProfile.update({ where: { id: business.id }, data: { categoryId: category.id } });
            return;
        }
        const copy = await tx.businessProfile.create({
            data: { userId, categoryId: category.id, name: business.name, description: business.description },
            select: { id: true },
        });
        await tx.analysisRun.update({ where: { id: row.id }, data: { businessProfileId: copy.id } });
    }
    async remove(userId, id) {
        const row = await this.prisma.analysisRun.findFirst({ where: { id, userId, deletedAt: null }, select: { status: true } });
        if (!row)
            throw notFound();
        if (row.status === 'running' || row.status === 'queued') {
            throw new ApiError(409, 'run_active', 'Wait for the analysis to finish before deleting it.');
        }
        await this.prisma.analysisRun.update({ where: { id }, data: { deletedAt: new Date() } });
    }
    async generate(userId, id) {
        const run = await this.prisma.analysisRun.findFirst({ where: { id, userId, deletedAt: null } });
        if (!run)
            throw notFound();
        if (run.status !== 'draft')
            throw new ApiError(409, 'run_not_draft', 'Only a draft can be run.');
        const inputs = run.inputs;
        const missing = [];
        if (!run.name.trim())
            missing.push('name');
        if (run.kind === 'search' && !inputs.targetCustomers?.length)
            missing.push('customers');
        if (missing.length)
            throw new ApiError(422, 'run_incomplete', 'Finish the draft before running it.', { missing });
        const usageId = await this.entitlements.reserve(userId, run.id);
        const moved = await this.prisma.analysisRun.updateMany({
            where: { id, userId, status: 'draft' },
            data: { status: 'queued', step: 6, stage: null, progress: 0, usageRecordId: usageId, cancelRequested: false, errorMessage: null },
        });
        if (moved.count !== 1) {
            await this.entitlements.release(usageId);
            throw new ApiError(409, 'run_not_draft', 'Only a draft can be run.');
        }
        return this.get(userId, id);
    }
    async cancel(userId, id) {
        const run = await this.prisma.analysisRun.findFirst({ where: { id, userId, deletedAt: null } });
        if (!run)
            throw notFound();
        if (run.status === 'queued') {
            const moved = await this.prisma.analysisRun.updateMany({
                where: { id, status: 'queued' },
                data: { status: 'cancelled', completedAt: new Date(), cancelRequested: true },
            });
            if (moved.count === 1 && run.usageRecordId)
                await this.entitlements.release(run.usageRecordId);
        }
        else if (run.status === 'running') {
            await this.prisma.analysisRun.updateMany({ where: { id, status: 'running' }, data: { cancelRequested: true } });
        }
        else {
            throw new ApiError(409, 'run_not_active', 'This analysis is not running.');
        }
        return this.get(userId, id);
    }
    async duplicate(userId, id) {
        const source = await this.prisma.analysisRun.findFirst({ where: { id, userId, deletedAt: null }, include: runInclude });
        if (!source)
            throw notFound();
        const draft = await this.create(userId, {
            name: source.name,
            businessTypeId: source.business.category.slug,
            businessId: source.businessProfileId,
            kind: source.kind,
        });
        return this.update(userId, draft.id, { step: 1, inputs: source.inputs });
    }
    async results(userId, id) {
        const run = await this.get(userId, id);
        const rows = await this.prisma.locationAnalysis.findMany({
            where: { analysisRunId: id, run: { userId }, rank: { gt: 0, lt: 100 } },
            orderBy: { rank: 'asc' },
            select: { id: true, rank: true, overallScore: true, confidenceLevel: true, inputSnapshot: true },
        });
        const existing = await this.existingView(userId, run);
        const stored = rows[0]?.inputSnapshot?.result;
        return {
            run,
            existing,
            modelVersion: stored?.modelVersion ?? null,
            provenance: (stored?.provenance ?? []).map((p) => ({
                dataset: p.dataset,
                source: p.source,
                version: p.version,
                licence: p.licence,
                retrievedAt: p.retrievedAt,
                limitations: p.limitations,
            })),
            sites: rows.map((r) => {
                const result = r.inputSnapshot?.result;
                const factors = Object.fromEntries(FACTOR_KEYS.map((k) => [k, result?.factors[k]?.score ?? null]));
                const lists = factorLists(factors);
                return {
                    strengths: lists.strengths,
                    weaknesses: lists.weaknesses,
                    factors,
                    rank: r.rank ?? 0,
                    analysisId: r.id,
                    lng: result?.location.lng ?? 0,
                    lat: result?.location.lat ?? 0,
                    score: r.overallScore === null ? null : Number(r.overallScore),
                    confidence: r.confidenceLevel,
                    khan: result?.khan?.name ?? null,
                };
            }),
        };
    }
    async cells(userId, id) {
        const run = await this.prisma.analysisRun.findFirst({ where: { id, userId, deletedAt: null } });
        if (!run)
            throw notFound();
        if (run.status !== 'done')
            throw new ApiError(409, 'run_not_ready', 'This analysis has no results yet.');
        const rows = await this.prisma.runCell.findMany({ where: { runId: id }, orderBy: { cellIndex: 'asc' } });
        const summary = run.summary;
        const pcodes = [...new Set(rows.map((c) => c.sangkatPcode).filter((p) => p !== null))];
        const names = pcodes.length
            ? await this.prisma.sangkat.findMany({ where: { pcode: { in: pcodes } }, select: { pcode: true, name: true, nameKm: true, khanCode: true } })
            : [];
        const source = pcodes.length ? (await this.datasets.current()).get(DATASET.sangkats) : undefined;
        return {
            radiusM: summary.radiusM ?? 1000,
            weights: summary.weights ?? {},
            cells: rows.map((c) => [
                c.cellIndex, c.lng, c.lat, c.population, c.target, c.competition, c.accessibility, c.facilities, c.score,
                c.residents, c.competitors, c.magnets, c.commercialPlaces, c.busStops, c.roadLengthM, c.roadDistanceM,
                c.khanCode, c.sangkatPcode,
            ]),
            hasCounts: rows.some((c) => c.commercialPlaces !== null),
            sangkats: Object.fromEntries(names.map((s) => [s.pcode, { name: s.name, nameKm: s.nameKm, khanCode: s.khanCode }])),
            sangkatSource: source ? { source: source.sourceName, licence: source.licenseName, retrievedAt: source.retrievedAt.toISOString().slice(0, 10) } : null,
        };
    }
    async existingView(userId, run) {
        const summary = run.summary.existing;
        if (run.kind !== 'evaluate' || !summary)
            return null;
        const row = await this.prisma.locationAnalysis.findFirst({
            where: { id: summary.analysisId, run: { userId } },
            select: { inputSnapshot: true },
        });
        const result = row?.inputSnapshot?.result;
        return { ...summary, lng: result?.location.lng ?? 0, lat: result?.location.lat ?? 0 };
    }
    async summary(userId) {
        const groups = await this.prisma.analysisRun.groupBy({ by: ['status'], where: { userId, deletedAt: null }, _count: { _all: true } });
        const byStatus = { draft: 0, queued: 0, running: 0, done: 0, failed: 0, archived: 0, cancelled: 0 };
        for (const g of groups)
            byStatus[g.status] = g._count._all;
        return { total: Object.entries(byStatus).filter(([s]) => s !== 'archived').reduce((a, [, n]) => a + n, 0), byStatus };
    }
    async archive(userId, id) {
        const run = await this.prisma.analysisRun.findFirst({ where: { id, userId, deletedAt: null } });
        if (!run)
            throw notFound();
        if (!['done', 'failed', 'cancelled'].includes(run.status)) {
            throw new ApiError(409, 'run_not_archivable', 'Only a finished, failed or cancelled analysis can be archived.');
        }
        const summary = { ...run.summary, archivedFrom: run.status };
        await this.prisma.analysisRun.updateMany({
            where: { id, status: run.status },
            data: { status: 'archived', summary: summary },
        });
        return this.get(userId, id);
    }
    async restore(userId, id) {
        const run = await this.prisma.analysisRun.findFirst({ where: { id, userId, deletedAt: null } });
        if (!run)
            throw notFound();
        if (run.status !== 'archived')
            throw new ApiError(409, 'run_not_archived', 'This analysis is not archived.');
        const { archivedFrom, ...rest } = run.summary;
        await this.prisma.analysisRun.updateMany({
            where: { id, status: 'archived' },
            data: { status: archivedFrom ?? 'done', summary: rest },
        });
        return this.get(userId, id);
    }
    async rerun(userId, id) {
        const source = await this.prisma.analysisRun.findFirst({ where: { id, userId, deletedAt: null }, select: { status: true } });
        if (!source)
            throw notFound();
        if (['draft', 'queued', 'running'].includes(source.status)) {
            throw new ApiError(409, 'run_not_rerunnable', 'Finish or cancel this analysis before running it again.');
        }
        const draft = await this.duplicate(userId, id);
        try {
            return await this.generate(userId, draft.id);
        }
        catch (error) {
            await this.prisma.analysisRun.updateMany({ where: { id: draft.id }, data: { deletedAt: new Date() } });
            throw error;
        }
    }
    async evaluate(userId, input) {
        const current = await this.datasets.current();
        const khans = current.get(DATASET.khans);
        if (!khans)
            throw new ApiError(503, 'dataset_unavailable', 'The district boundaries are not loaded.');
        const khan = await this.areaRepo.khanAt(khans.id, { lng: input.lng, lat: input.lat });
        if (!khan)
            throw new ApiError(422, 'outside_service_area', 'That point is outside the mapped Phnom Penh area.');
        const draft = await this.create(userId, {
            name: input.name,
            businessTypeId: input.businessTypeId,
            businessId: input.businessId,
            kind: 'evaluate',
            inputs: {
                existingLocation: { lng: input.lng, lat: input.lat },
                area: { city: 'phnom-penh', ...(input.districtId ? { districtId: input.districtId } : {}) },
                preferences: { ...(input.radiusM ? { radiusM: input.radiusM } : {}) },
            },
        });
        try {
            return await this.generate(userId, draft.id);
        }
        catch (error) {
            await this.prisma.analysisRun.updateMany({ where: { id: draft.id }, data: { deletedAt: new Date() } });
            throw error;
        }
    }
    async businesses(userId) {
        const rows = await this.prisma.businessProfile.findMany({
            where: { userId, deletedAt: null },
            include: { category: { select: { slug: true, name: true } } },
            orderBy: { updatedAt: 'desc' },
            take: 100,
        });
        return rows.map((b) => ({ id: b.id, name: b.name, businessTypeId: b.category.slug, businessTypeName: b.category.name }));
    }
    async areas() {
        const rows = await this.prisma.geographicArea.findMany({
            where: { areaType: { in: ['city', 'district'] } },
            select: { id: true, name: true, areaType: true, code: true },
            orderBy: { name: 'asc' },
        });
        const current = await this.datasets.current();
        const sangkatVersion = current.get(DATASET.sangkats)?.id;
        const sangkats = sangkatVersion
            ? await this.prisma.sangkat.findMany({
                where: { datasetVersionId: sangkatVersion },
                select: { pcode: true, name: true, khanCode: true },
                orderBy: { name: 'asc' },
            })
            : [];
        const city = rows.find((r) => r.areaType === 'city');
        if (!city)
            throw new ApiError(503, 'areas_missing', 'The city areas are not loaded.');
        return {
            city: { id: city.id, name: city.name },
            districts: rows.filter((r) => r.areaType === 'district').map((r) => ({ id: r.id, name: r.name, code: r.code ?? '' })),
            sangkats,
            comingSoon: COMING_SOON_CITIES.map((c) => ({ code: c.code, name: c.name })),
        };
    }
};
RunsService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [PrismaService,
        EntitlementService,
        AreaRepository,
        DatasetRepository])
], RunsService);
export { RunsService };
//# sourceMappingURL=runs.service.js.map