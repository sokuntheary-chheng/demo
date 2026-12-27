import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import {
  analysisIdSchema,
  createComparisonSchema,
  createMyComparisonSchema,
  previewComparisonSchema,
  updateMyComparisonSchema,
  type MyComparisonSummary,
  MAX_SAVED_COMPARISONS,
} from '@where2open/contracts';
import { EntitlementService } from '../billing/entitlement.service.js';
import { GuestWorkspaceService } from '../analysis/guest-workspace.service.js';
import { ApiError } from '../common/api-error.js';
import { KeyedLock } from '../common/gate.js';
import { parseOrThrow } from '../common/zod.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { checkCompatible, compareAnalyses, type ComparisonBody } from './compare.js';

export interface ComparisonResult extends ComparisonBody {
  id: string;
  createdAt: string;
  name: string | null;
  preferredAnalysisId?: string | null;
}

@Injectable()
export class ComparisonsService {
  constructor(
    private readonly workspace: GuestWorkspaceService,
    private readonly prisma: PrismaService,
    private readonly entitlements: EntitlementService,
  ) {}

  async create(body: unknown): Promise<ComparisonResult> {
    const req = parseOrThrow(createComparisonSchema, body);
    const stored = await this.workspace.findMany(req.analysisIds);
    const found = new Set(stored.map((s) => s.result.id));
    const missing = req.analysisIds.filter((id) => !found.has(id));
    if (missing.length) throw new ApiError(404, 'analysis_not_found', 'Some analyses were not found.', { missing });

    const ordered = req.analysisIds.map((id) => stored.find((s) => s.result.id === id)!);
    const analyses = ordered.map((s) => s.result);
    const compat = checkCompatible(analyses);
    if (!compat.ok) throw new ApiError(422, compat.code, compat.message);

    const body_ = compareAnalyses(analyses);
    const result: ComparisonResult = {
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
        comparisonContext: result as unknown as Prisma.InputJsonValue,
        items: {
          create: result.items.map((item) => ({
            candidateLocationId: candidateOf.get(item.analysisId)!,
            locationAnalysisId: item.analysisId,
            displayOrder: item.rank,
          })),
        },
      },
    });
    return result;
  }

  async get(id: string): Promise<ComparisonResult> {
    const parsed = parseOrThrow(analysisIdSchema, id);
    const row = await this.prisma.locationComparison.findFirst({
      where: { id: parsed, items: { none: { analysis: { analysisRunId: { not: null } } } } },
      select: { comparisonContext: true },
    });
    if (!row) throw new ApiError(404, 'comparison_not_found', 'No comparison with that id.');
    return row.comparisonContext as unknown as ComparisonResult;
  }

  private async loadOwned(userId: string, ids: string[]) {
    await this.entitlements.assertCompareLimit(userId, ids.length);
    const stored = await this.workspace.findManyForUser(ids, userId);
    const found = new Set(stored.map((s) => s.result.id));
    const missing = ids.filter((id) => !found.has(id));
    if (missing.length) throw new ApiError(404, 'analysis_not_found', 'Some analyses were not found.', { missing });
    const ordered = ids.map((id) => stored.find((s) => s.result.id === id)!);
    const analyses = ordered.map((s) => s.result);
    const compat = checkCompatible(analyses);
    if (!compat.ok) throw new ApiError(422, compat.code, compat.message);
    return { ordered, body: compareAnalyses(analyses) };
  }

  /** Compares without saving, for the compare page. */
  async previewForUser(userId: string, body: unknown): Promise<ComparisonResult> {
    const req = parseOrThrow(previewComparisonSchema, body);
    const { body: compared } = await this.loadOwned(userId, req.analysisIds);
    return { id: '', createdAt: new Date().toISOString(), name: null, preferredAnalysisId: null, ...compared };
  }

  private readonly saving = new KeyedLock();

  createForUser(userId: string, body: unknown): Promise<ComparisonResult> {
    return this.saving.run(userId, () => this.saveForUser(userId, body));
  }

  private async saveForUser(userId: string, body: unknown): Promise<ComparisonResult> {
    const saved = await this.prisma.locationComparison.count({
      where: { userId, items: { none: { analysis: { run: { deletedAt: { not: null } } } } } },
    });
    if (saved >= MAX_SAVED_COMPARISONS) {
      throw new ApiError(403, 'comparison_limit', `You can keep up to ${MAX_SAVED_COMPARISONS} comparisons. Delete one first.`);
    }
    const req = parseOrThrow(createMyComparisonSchema, body);
    const { ordered, body: compared } = await this.loadOwned(userId, req.analysisIds);
    const result: ComparisonResult = {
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
        comparisonContext: result as unknown as Prisma.InputJsonValue,
        items: {
          create: result.items.map((item) => ({
            candidateLocationId: candidateOf.get(item.analysisId)!,
            locationAnalysisId: item.analysisId,
            displayOrder: item.rank,
          })),
        },
      },
    });
    return result;
  }

  async listForUser(userId: string): Promise<MyComparisonSummary[]> {
    const rows = await this.prisma.locationComparison.findMany({
      where: {
        userId,
        items: { some: { analysis: { analysisRunId: { not: null } } }, none: { analysis: { run: { deletedAt: { not: null } } } } },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
      select: { id: true, name: true, createdAt: true, comparisonContext: true },
    });
    return rows.map((r) => {
      const ctx = r.comparisonContext as unknown as ComparisonResult;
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

  async getForUser(userId: string, id: string): Promise<ComparisonResult> {
    const parsed = parseOrThrow(analysisIdSchema, id);
    const row = await this.prisma.locationComparison.findFirst({
      where: { id: parsed, userId, items: { none: { analysis: { run: { deletedAt: { not: null } } } } } },
      select: { comparisonContext: true, name: true },
    });
    if (!row) throw new ApiError(404, 'comparison_not_found', 'No comparison with that id.');
    return { ...(row.comparisonContext as unknown as ComparisonResult), name: row.name };
  }

  async updateForUser(userId: string, id: string, body: unknown): Promise<ComparisonResult> {
    const parsed = parseOrThrow(analysisIdSchema, id);
    const patch = parseOrThrow(updateMyComparisonSchema, body);
    const current = await this.getForUser(userId, parsed);
    if (patch.preferredAnalysisId && !current.items.some((i) => i.analysisId === patch.preferredAnalysisId)) {
      throw new ApiError(422, 'preferred_not_compared', 'The preferred site must be one of the compared sites.');
    }
    const next: ComparisonResult = {
      ...current,
      ...(patch.name !== undefined ? { name: patch.name } : {}),
      ...(patch.preferredAnalysisId !== undefined ? { preferredAnalysisId: patch.preferredAnalysisId } : {}),
    };
    await this.prisma.locationComparison.updateMany({
      where: { id: parsed, userId },
      data: { name: next.name, comparisonContext: next as unknown as Prisma.InputJsonValue },
    });
    return next;
  }

  async removeForUser(userId: string, id: string): Promise<void> {
    const parsed = parseOrThrow(analysisIdSchema, id);
    const result = await this.prisma.locationComparison.deleteMany({ where: { id: parsed, userId } });
    if (result.count === 0) throw new ApiError(404, 'comparison_not_found', 'No comparison with that id.');
  }
}
