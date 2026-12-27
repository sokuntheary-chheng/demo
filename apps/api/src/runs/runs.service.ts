import { areaSelection } from '@where2open/contracts';
import { checkSelection } from '../coverage/area-selection.js';
import { Injectable } from '@nestjs/common';
import {
  COMING_SOON_CITIES,
  MAX_ACTIVE_RUNS,
  MAX_DRAFTS,
  MAX_QUEUED_RUNS,
  MAX_SAVED_ANALYSES,
  type AreasView,
  type BusinessView,
  type DraftInputs,
  type RunCellsView,
  type RunKind,
  type RunResultsView,
  type RunsSummaryView,
  type RunStage,
  type RunStatus,
  type RunSummary,
  type RunView,
  type TrashedRunView,
} from '@where2open/contracts';
import type { AnalysisResult } from '../analysis/analysis.types.js';
import { FACTOR_KEYS } from '@where2open/scoring';
import { factorLists } from './existing.js';
import { eraseRun } from './erase-run.js';
import { EntitlementService } from '../billing/entitlement.service.js';
import { AreaRepository } from '../spatial/area.repository.js';
import { DatasetRepository } from '../spatial/dataset.repository.js';
import { DATASET } from '../spatial/datasets.js';
import { ApiError } from '../common/api-error.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

const runInclude = { business: { include: { category: { select: { slug: true, name: true } } } } } satisfies Prisma.AnalysisRunInclude;
type RunRow = Prisma.AnalysisRunGetPayload<{ include: typeof runInclude }>;

export type RunSort = 'updated' | 'name' | 'score';

export interface RunQuery {
  status?: RunStatus;
  businessTypeId?: string;
  q?: string;
  sort?: RunSort;
}

function toView(row: RunRow): RunView {
  return {
    id: row.id,
    name: row.name,
    kind: row.kind as RunKind,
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
    private readonly areaRepo: AreaRepository,
    private readonly datasets: DatasetRepository,
  ) {}

  async create(
    userId: string,
    input: { name?: string; businessTypeId: string; businessId?: string; description?: string; kind?: RunKind; inputs?: DraftInputs },
  ): Promise<RunView> {
    const category = await this.prisma.businessCategory.findUnique({ where: { slug: input.businessTypeId } });
    if (!category) throw new ApiError(404, 'business_type_not_found', `Unknown business type "${input.businessTypeId}".`);
    if (!category.isActive) throw new ApiError(422, 'business_type_inactive', `"${category.name}" is not available yet.`);
    const name = input.name?.trim() || `${category.name} analysis`;
    const description = input.description?.trim() || undefined;

    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId}::uuid FOR UPDATE`;
      await this.assertDraftRoom(tx, userId);
      let businessId = input.businessId;
      if (businessId) {
        const business = await tx.businessProfile.findFirst({ where: { id: businessId, userId, deletedAt: null } });
        if (!business) throw new ApiError(404, 'business_not_found', 'Business not found.');
        if (business.categoryId !== category.id) {
          throw new ApiError(422, 'business_type_mismatch', 'This business has a different type.');
        }
      } else {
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
          ...(input.inputs ? { inputs: input.inputs as Prisma.InputJsonValue } : {}),
        },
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

  async update(
    userId: string,
    id: string,
    patch: { name?: string; businessTypeId?: string; step?: number; inputs?: DraftInputs },
  ): Promise<RunView> {
    return this.prisma.$transaction(async (tx) => {
      const row = await tx.analysisRun.findFirst({ where: { id, userId, deletedAt: null }, include: runInclude });
      if (!row) throw notFound();
      if (row.status !== 'draft') throw new ApiError(409, 'run_not_editable', 'Only a draft can be edited.');

      const merged = patch.inputs ? { ...(row.inputs as DraftInputs), ...patch.inputs } : undefined;
      if (patch.inputs?.area) await checkSelection(tx, areaSelection(patch.inputs.area));
      if (merged?.primaryCustomer && !merged.targetCustomers?.includes(merged.primaryCustomer)) {
        throw new ApiError(422, 'primary_customer_not_selected', 'The primary customer group must be one of the selected groups.');
      }
      if (patch.businessTypeId !== undefined) await this.changeType(tx, userId, row, patch.businessTypeId);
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
      const profileId = (await tx.analysisRun.findUniqueOrThrow({ where: { id }, select: { businessProfileId: true } })).businessProfileId;
      if (patch.inputs?.targetCustomers) profile.targetCustomers = patch.inputs.targetCustomers;
      if (patch.inputs?.budget) {
        profile.budgetMin = patch.inputs.budget.min ?? null;
        profile.budgetMax = patch.inputs.budget.max ?? null;
        profile.currency = patch.inputs.budget.currency;
      }
      if (Object.keys(profile).length) await tx.businessProfile.update({ where: { id: profileId }, data: profile });

      return toView(await tx.analysisRun.findUniqueOrThrow({ where: { id }, include: runInclude }));
    });
  }

  /** Changes a draft's business type. A business shared with other analyses is left alone: the draft gets its own copy. */
  private async changeType(
    tx: Prisma.TransactionClient,
    userId: string,
    row: { id: string; businessProfileId: string },
    slug: string,
  ): Promise<void> {
    const category = await tx.businessCategory.findUnique({ where: { slug } });
    if (!category) throw new ApiError(404, 'business_type_not_found', `Unknown business type "${slug}".`);
    if (!category.isActive) throw new ApiError(422, 'business_type_inactive', `"${category.name}" is not available yet.`);
    const business = await tx.businessProfile.findUniqueOrThrow({ where: { id: row.businessProfileId } });
    if (business.categoryId === category.id) return;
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

  async remove(userId: string, id: string): Promise<void> {
    const row = await this.prisma.analysisRun.findFirst({ where: { id, userId, deletedAt: null }, select: { status: true } });
    if (!row) throw notFound();
    if (row.status === 'running' || row.status === 'queued') {
      throw new ApiError(409, 'run_active', 'Wait for the analysis to finish before deleting it.');
    }
    await this.prisma.analysisRun.update({ where: { id }, data: { deletedAt: new Date() } });
  }

  async trash(userId: string): Promise<TrashedRunView[]> {
    const rows = await this.prisma.analysisRun.findMany({
      where: { userId, deletedAt: { not: null }, purgedAt: null },
      include: runInclude,
      orderBy: { deletedAt: 'desc' },
      take: 100,
    });
    return rows.map((row) => ({ ...toView(row), deletedAt: row.deletedAt!.toISOString() }));
  }

  async untrash(userId: string, id: string): Promise<RunView> {
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId}::uuid FOR UPDATE`;
      const row = await tx.analysisRun.findFirst({ where: { id, userId, deletedAt: { not: null }, purgedAt: null }, select: { status: true } });
      if (!row) throw notFound();
      if (row.status === 'draft') await this.assertDraftRoom(tx, userId);
      await tx.analysisRun.update({ where: { id }, data: { deletedAt: null } });
    });
    return this.get(userId, id);
  }

  /** Gone for good: the run and everything made from it leave the database. */
  async purge(userId: string, id: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId}::uuid FOR UPDATE`;
      const row = await tx.analysisRun.findFirst({ where: { id, userId, purgedAt: null }, select: { status: true, discoverySearchId: true } });
      if (!row) throw notFound();
      if (row.status === 'running' || row.status === 'queued') {
        throw new ApiError(409, 'run_active', 'Wait for the analysis to finish before deleting it.');
      }
      await eraseRun(tx, id, row.discoverySearchId);
    });
  }

  private async assertDraftRoom(tx: Prisma.TransactionClient, userId: string): Promise<void> {
    const drafts = await tx.analysisRun.count({ where: { userId, status: 'draft', deletedAt: null } });
    if (drafts >= MAX_DRAFTS) {
      throw new ApiError(403, 'draft_limit', `You can keep up to ${MAX_DRAFTS} drafts. Finish or delete one first.`);
    }
  }

  /** Queues a finished draft. The monthly quota is reserved first, so a run never starts without a unit to pay for it. */
  async generate(userId: string, id: string): Promise<RunView> {
    const run = await this.prisma.analysisRun.findFirst({ where: { id, userId, deletedAt: null } });
    if (!run) throw notFound();
    if (run.status !== 'draft') throw new ApiError(409, 'run_not_draft', 'Only a draft can be run.');
    const inputs = run.inputs as DraftInputs;
    const missing: string[] = [];
    if (!run.name.trim()) missing.push('name');
    if (run.kind === 'search' && !inputs.targetCustomers?.length) missing.push('customers');
    if (missing.length) throw new ApiError(422, 'run_incomplete', 'Finish the draft before running it.', { missing });

    await this.queue(userId, id);
    return this.get(userId, id);
  }

  /**
   * Moves the draft to the queue and takes the quota unit in one transaction, so of two parallel requests only one
   * gets past the draft check and a refused request leaves the draft as it was.
   */
  private async queue(userId: string, id: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId}::uuid FOR UPDATE`;
      const active = await tx.analysisRun.count({ where: { userId, status: { in: ['queued', 'running'] } } });
      const moved = await tx.analysisRun.updateMany({
        where: { id, userId, status: 'draft', deletedAt: null },
        data: { status: 'queued', step: 6, stage: null, progress: 0, cancelRequested: false, errorMessage: null },
      });
      if (moved.count !== 1) throw new ApiError(409, 'run_not_draft', 'Only a draft can be run.');
      // The run just queued is in this count. Failed and cancelled runs keep no results, so they take no place.
      const kept = await tx.analysisRun.count({
        where: { userId, purgedAt: null, status: { in: ['queued', 'running', 'done', 'archived'] } },
      });
      if (kept > MAX_SAVED_ANALYSES) {
        throw new ApiError(
          403,
          'saved_limit',
          `You can keep up to ${MAX_SAVED_ANALYSES} analyses, the Trash included. Delete one permanently to make room.`,
        );
      }
      if (active >= MAX_ACTIVE_RUNS) {
        throw new ApiError(429, 'active_run_limit', `Up to ${MAX_ACTIVE_RUNS} analyses can run at a time. Wait for one to finish.`);
      }
      if ((await tx.analysisRun.count({ where: { status: 'queued' } })) > MAX_QUEUED_RUNS) {
        throw new ApiError(503, 'queue_full', 'The service is busy. Try again in a few minutes.');
      }
      const usageRecordId = await this.entitlements.reserve(userId, id, tx);
      await tx.analysisRun.update({ where: { id }, data: { usageRecordId } });
    });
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
      if (moved.count === 1) {
        await this.prisma.runCell.deleteMany({ where: { runId: id } });
        if (run.usageRecordId) await this.entitlements.release(run.usageRecordId);
      }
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
      kind: source.kind as RunKind,
    });
    return this.update(userId, draft.id, { step: 1, inputs: source.inputs as DraftInputs });
  }

  async results(userId: string, id: string): Promise<RunResultsView> {
    const run = await this.get(userId, id);
    const rows = await this.prisma.locationAnalysis.findMany({
      where: { analysisRunId: id, run: { userId }, rank: { gt: 0, lt: 100 } },
      orderBy: { rank: 'asc' },
      select: { id: true, rank: true, overallScore: true, confidenceLevel: true, inputSnapshot: true },
    });
    const existing = await this.existingView(userId, run);
    const stored = (rows[0]?.inputSnapshot as { result?: AnalysisResult } | null)?.result;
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
        const result = (r.inputSnapshot as { result?: AnalysisResult } | null)?.result;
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

  /** Every scored cell with its stored figures, for the map, the list and the charts. */
  async cells(userId: string, id: string): Promise<RunCellsView> {
    const run = await this.prisma.analysisRun.findFirst({ where: { id, userId, deletedAt: null } });
    if (!run) throw notFound();
    if (run.status !== 'done') throw new ApiError(409, 'run_not_ready', 'This analysis has no results yet.');
    const rows = await this.prisma.runCell.findMany({ where: { runId: id }, orderBy: { cellIndex: 'asc' } });
    const summary = run.summary as RunSummary;
    const pcodes = [...new Set(rows.map((c) => c.sangkatPcode).filter((p): p is string => p !== null))];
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

  private async existingView(userId: string, run: RunView): Promise<RunResultsView['existing']> {
    const summary = run.summary.existing;
    if (run.kind !== 'evaluate' || !summary) return null;
    const row = await this.prisma.locationAnalysis.findFirst({
      where: { id: summary.analysisId, run: { userId } },
      select: { inputSnapshot: true },
    });
    const result = (row?.inputSnapshot as { result?: AnalysisResult } | null)?.result;
    return { ...summary, lng: result?.location.lng ?? 0, lat: result?.location.lat ?? 0 };
  }

  /** Counts for the dashboard tiles. Archived analyses are counted apart from the total. */
  async summary(userId: string): Promise<RunsSummaryView> {
    const groups = await this.prisma.analysisRun.groupBy({ by: ['status'], where: { userId, deletedAt: null }, _count: { _all: true } });
    const byStatus = { draft: 0, queued: 0, running: 0, done: 0, failed: 0, archived: 0, cancelled: 0 } as RunsSummaryView['byStatus'];
    for (const g of groups) byStatus[g.status] = g._count._all;
    return { total: Object.entries(byStatus).filter(([s]) => s !== 'archived').reduce((a, [, n]) => a + n, 0), byStatus };
  }

  /** Finished, failed and cancelled analyses can be put away; restore puts them back where they were. */
  async archive(userId: string, id: string): Promise<RunView> {
    const run = await this.prisma.analysisRun.findFirst({ where: { id, userId, deletedAt: null } });
    if (!run) throw notFound();
    if (!['done', 'failed', 'cancelled'].includes(run.status)) {
      throw new ApiError(409, 'run_not_archivable', 'Only a finished, failed or cancelled analysis can be archived.');
    }
    const summary = { ...(run.summary as RunSummary), archivedFrom: run.status };
    await this.prisma.analysisRun.updateMany({
      where: { id, status: run.status },
      data: { status: 'archived', summary: summary as unknown as Prisma.InputJsonValue },
    });
    return this.get(userId, id);
  }

  async restore(userId: string, id: string): Promise<RunView> {
    const run = await this.prisma.analysisRun.findFirst({ where: { id, userId, deletedAt: null } });
    if (!run) throw notFound();
    if (run.status !== 'archived') throw new ApiError(409, 'run_not_archived', 'This analysis is not archived.');
    const { archivedFrom, ...rest } = run.summary as RunSummary;
    await this.prisma.analysisRun.updateMany({
      where: { id, status: 'archived' },
      data: { status: archivedFrom ?? 'done', summary: rest as unknown as Prisma.InputJsonValue },
    });
    return this.get(userId, id);
  }

  /** Runs a finished analysis again as a new run with the same answers. A refused quota leaves nothing behind. */
  async rerun(userId: string, id: string): Promise<RunView> {
    const source = await this.prisma.analysisRun.findFirst({ where: { id, userId, deletedAt: null }, select: { status: true } });
    if (!source) throw notFound();
    if (['draft', 'queued', 'running'].includes(source.status)) {
      throw new ApiError(409, 'run_not_rerunnable', 'Finish or cancel this analysis before running it again.');
    }
    const draft = await this.duplicate(userId, id);
    try {
      return await this.generate(userId, draft.id);
    } catch (error) {
      await this.discard(draft.id);
      throw error;
    }
  }

  /** A draft the system made and could not run. It never shows in the owner's Trash. */
  private async discard(id: string): Promise<void> {
    const now = new Date();
    await this.prisma.analysisRun.updateMany({ where: { id }, data: { deletedAt: now, purgedAt: now } });
  }

  /** Scores the owner's existing location and searches for better places nearby. One analysis from the plan. */
  async evaluate(
    userId: string,
    input: { name: string; businessTypeId: string; businessId?: string; lng: number; lat: number; radiusM?: number; districtId?: string },
  ): Promise<RunView> {
    const current = await this.datasets.current();
    const khans = current.get(DATASET.khans);
    if (!khans) throw new ApiError(503, 'dataset_unavailable', 'The district boundaries are not loaded.');
    const khan = await this.areaRepo.khanAt(khans.id, { lng: input.lng, lat: input.lat });
    if (!khan) throw new ApiError(422, 'outside_service_area', 'That point is outside the mapped Phnom Penh area.');

    const draft = await this.create(userId, {
      name: input.name,
      businessTypeId: input.businessTypeId,
      businessId: input.businessId,
      kind: 'evaluate',
      inputs: {
        existingLocation: { lng: input.lng, lat: input.lat },
        area: { city: 'phnom-penh', ...(input.districtId ? { districtId: input.districtId } : {}) },
        preferences: { ...(input.radiusM ? { radiusM: input.radiusM as 1000 } : {}) },
      },
    });
    try {
      return await this.generate(userId, draft.id);
    } catch (error) {
      await this.discard(draft.id);
      throw error;
    }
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
    if (!city) throw new ApiError(503, 'areas_missing', 'The city areas are not loaded.');
    return {
      city: { id: city.id, name: city.name },
      districts: rows.filter((r) => r.areaType === 'district').map((r) => ({ id: r.id, name: r.name, code: r.code ?? '' })),
      sangkats,
      comingSoon: COMING_SOON_CITIES.map((c) => ({ code: c.code, name: c.name })),
    };
  }
}
