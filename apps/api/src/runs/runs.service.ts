import { Injectable } from '@nestjs/common';
import {
  COMING_SOON_CITIES,
  MAX_DRAFTS,
  type AreasView,
  type BusinessView,
  type DraftInputs,
  type RunResultsView,
  type RunStage,
  type RunStatus,
  type RunSummary,
  type RunView,
} from '@where2open/contracts';
import type { AnalysisResult } from '../analysis/analysis.types.js';
import { EntitlementService } from '../billing/entitlement.service.js';
import { ApiError } from '../common/api-error.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

const runInclude = { business: { include: { category: { select: { slug: true, name: true } } } } } satisfies Prisma.AnalysisRunInclude;
type RunRow = Prisma.AnalysisRunGetPayload<{ include: typeof runInclude }>;

export type RunSort = 'updated' | 'name' | 'score';

export interface RunQuery {
  status?: RunStatus;
  q?: string;
  sort?: RunSort;
}

function toView(row: RunRow): RunView {
  return {
    id: row.id,
    name: row.name,
    status: row.status,
    step: row.step,
    businessId: row.businessProfileId,
    businessTypeId: row.business.category.slug,
    businessTypeName: row.business.category.name,
    inputs: row.inputs as DraftInputs,
    bestScore: row.bestScore,
    stage: row.stage as RunStage | null,
    progress: row.progress,
    errorCode: row.status === 'failed' ? row.errorMessage : null,
    summary: row.summary as RunSummary,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    startedAt: row.startedAt?.toISOString() ?? null,
    completedAt: row.completedAt?.toISOString() ?? null,
  };
}

const notFound = () => new ApiError(404, 'run_not_found', 'Analysis not found.');

/** Every query here filters by the signed-in user's id, so one account can never read or change another's work. */
@Injectable()
export class RunsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly entitlements: EntitlementService,
  ) {}

  async create(userId: string, input: { name: string; businessTypeId: string; businessId?: string }): Promise<RunView> {
    const category = await this.prisma.businessCategory.findUnique({ where: { slug: input.businessTypeId } });
    if (!category) throw new ApiError(404, 'business_type_not_found', `Unknown business type "${input.businessTypeId}".`);
    if (!category.isActive) throw new ApiError(422, 'business_type_inactive', `"${category.name}" is not available yet.`);

    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId}::uuid FOR UPDATE`;
      const drafts = await tx.analysisRun.count({ where: { userId, status: 'draft', deletedAt: null } });
      if (drafts >= MAX_DRAFTS) {
        throw new ApiError(403, 'draft_limit', `You can keep up to ${MAX_DRAFTS} drafts. Finish or delete one first.`);
      }
      let businessId = input.businessId;
      if (businessId) {
        const business = await tx.businessProfile.findFirst({ where: { id: businessId, userId, deletedAt: null } });
        if (!business) throw new ApiError(404, 'business_not_found', 'Business not found.');
        if (business.categoryId !== category.id) {
          throw new ApiError(422, 'business_type_mismatch', 'This business has a different type.');
        }
      } else {
        const created = await tx.businessProfile.create({ data: { userId, categoryId: category.id, name: input.name }, select: { id: true } });
        businessId = created.id;
      }
      const row = await tx.analysisRun.create({
        data: { userId, businessProfileId: businessId, name: input.name },
        include: runInclude,
      });
      return toView(row);
    });
  }

  async get(userId: string, id: string): Promise<RunView> {
    const row = await this.prisma.analysisRun.findFirst({ where: { id, userId, deletedAt: null }, include: runInclude });
    if (!row) throw notFound();
    return toView(row);
  }

  async list(userId: string, query: RunQuery): Promise<RunView[]> {
    const orderBy: Prisma.AnalysisRunOrderByWithRelationInput =
      query.sort === 'name' ? { name: 'asc' } : query.sort === 'score' ? { bestScore: { sort: 'desc', nulls: 'last' } } : { updatedAt: 'desc' };
    const rows = await this.prisma.analysisRun.findMany({
      where: {
        userId,
        deletedAt: null,
        ...(query.status ? { status: query.status } : {}),
        ...(query.q ? { name: { contains: query.q, mode: 'insensitive' } } : {}),
      },
      include: runInclude,
      orderBy,
      take: 100,
    });
    return rows.map(toView);
  }

  async update(
    userId: string,
    id: string,
    patch: { name?: string; step?: number; inputs?: DraftInputs },
  ): Promise<RunView> {
    return this.prisma.$transaction(async (tx) => {
      const row = await tx.analysisRun.findFirst({ where: { id, userId, deletedAt: null }, include: runInclude });
      if (!row) throw notFound();
      if (row.status !== 'draft') throw new ApiError(409, 'run_not_editable', 'Only a draft can be edited.');

      const merged = patch.inputs ? { ...(row.inputs as DraftInputs), ...patch.inputs } : undefined;
      await tx.analysisRun.update({
        where: { id },
        data: {
          ...(patch.name !== undefined ? { name: patch.name } : {}),
          ...(patch.step !== undefined ? { step: patch.step } : {}),
          ...(merged ? { inputs: merged as Prisma.InputJsonValue } : {}),
        },
      });

      const profile: Prisma.BusinessProfileUpdateInput = {};
      if (patch.name !== undefined && (await tx.analysisRun.count({ where: { businessProfileId: row.businessProfileId, deletedAt: null } })) === 1) {
        profile.name = patch.name;
      }
      if (patch.inputs?.targetCustomers) profile.targetCustomers = patch.inputs.targetCustomers;
      if (patch.inputs?.budget) {
        profile.budgetMin = patch.inputs.budget.min ?? null;
        profile.budgetMax = patch.inputs.budget.max ?? null;
        profile.currency = patch.inputs.budget.currency;
      }
      if (Object.keys(profile).length) await tx.businessProfile.update({ where: { id: row.businessProfileId }, data: profile });

      return toView(await tx.analysisRun.findUniqueOrThrow({ where: { id }, include: runInclude }));
    });
  }

  async remove(userId: string, id: string): Promise<void> {
    const row = await this.prisma.analysisRun.findFirst({ where: { id, userId, deletedAt: null }, select: { status: true } });
    if (!row) throw notFound();
    if (row.status === 'running' || row.status === 'queued') {
      throw new ApiError(409, 'run_active', 'Wait for the analysis to finish before deleting it.');
    }
    await this.prisma.analysisRun.update({ where: { id }, data: { deletedAt: new Date() } });
  }

  /** Queues a finished draft. The monthly quota is reserved first, so a run never starts without a unit to pay for it. */
  async generate(userId: string, id: string): Promise<RunView> {
    const run = await this.prisma.analysisRun.findFirst({ where: { id, userId, deletedAt: null } });
    if (!run) throw notFound();
    if (run.status !== 'draft') throw new ApiError(409, 'run_not_draft', 'Only a draft can be run.');
    const inputs = run.inputs as DraftInputs;
    const missing: string[] = [];
    if (!run.name.trim()) missing.push('name');
    if (!inputs.targetCustomers?.length) missing.push('customers');
    if (missing.length) throw new ApiError(422, 'run_incomplete', 'Finish the draft before running it.', { missing });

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

  /** A queued run stops at once; a running one stops at its next checkpoint. Either way the quota unit comes back. */
  async cancel(userId: string, id: string): Promise<RunView> {
    const run = await this.prisma.analysisRun.findFirst({ where: { id, userId, deletedAt: null } });
    if (!run) throw notFound();
    if (run.status === 'queued') {
      const moved = await this.prisma.analysisRun.updateMany({
        where: { id, status: 'queued' },
        data: { status: 'cancelled', completedAt: new Date(), cancelRequested: true },
      });
      if (moved.count === 1 && run.usageRecordId) await this.entitlements.release(run.usageRecordId);
    } else if (run.status === 'running') {
      await this.prisma.analysisRun.updateMany({ where: { id, status: 'running' }, data: { cancelRequested: true } });
    } else {
      throw new ApiError(409, 'run_not_active', 'This analysis is not running.');
    }
    return this.get(userId, id);
  }

  /** A new draft with the same answers, so a finished, failed or cancelled analysis can be changed and run again. */
  async duplicate(userId: string, id: string): Promise<RunView> {
    const source = await this.prisma.analysisRun.findFirst({ where: { id, userId, deletedAt: null }, include: runInclude });
    if (!source) throw notFound();
    const draft = await this.create(userId, {
      name: source.name,
      businessTypeId: source.business.category.slug,
      businessId: source.businessProfileId,
    });
    return this.update(userId, draft.id, { step: 1, inputs: source.inputs as DraftInputs });
  }

  async results(userId: string, id: string): Promise<RunResultsView> {
    const run = await this.get(userId, id);
    const rows = await this.prisma.locationAnalysis.findMany({
      where: { analysisRunId: id, run: { userId } },
      orderBy: { rank: 'asc' },
      select: { id: true, rank: true, overallScore: true, confidenceLevel: true, inputSnapshot: true },
    });
    return {
      run,
      sites: rows.map((r) => {
        const result = (r.inputSnapshot as { result?: AnalysisResult } | null)?.result;
        return {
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

  async businesses(userId: string): Promise<BusinessView[]> {
    const rows = await this.prisma.businessProfile.findMany({
      where: { userId, deletedAt: null },
      include: { category: { select: { slug: true, name: true } } },
      orderBy: { updatedAt: 'desc' },
      take: 100,
    });
    return rows.map((b) => ({ id: b.id, name: b.name, businessTypeId: b.category.slug, businessTypeName: b.category.name }));
  }

  async areas(): Promise<AreasView> {
    const rows = await this.prisma.geographicArea.findMany({
      where: { areaType: { in: ['city', 'district'] } },
      select: { id: true, name: true, areaType: true },
      orderBy: { name: 'asc' },
    });
    const city = rows.find((r) => r.areaType === 'city');
    if (!city) throw new ApiError(503, 'areas_missing', 'The city areas are not loaded.');
    return {
      city: { id: city.id, name: city.name },
      districts: rows.filter((r) => r.areaType === 'district').map((r) => ({ id: r.id, name: r.name })),
      comingSoon: COMING_SOON_CITIES.map((c) => ({ code: c.code, name: c.name })),
    };
  }
}
