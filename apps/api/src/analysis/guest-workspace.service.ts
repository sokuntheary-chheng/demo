import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '../generated/prisma/client.js';
import { ApiError } from '../common/api-error.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AnalysisResult } from './analysis.types.js';
import type { ResolvedBusinessType } from '../catalog/business-types.service.js';
import type { ScoringInput } from '@where2open/scoring';
import { FACTOR_KEYS } from '@where2open/scoring';

export const DEMO_LABEL_PREFIX = 'Demo candidate:';
const WORKSPACE_NAME = 'Guest research';
const SEARCH_NAME = 'Point analyses';

export interface StoredAnalysis {
  result: AnalysisResult;
  candidateLocationId: string;
  projectId: string;
  userId: string;
  businessProfileId: string;
}

export interface SaveAnalysisArgs {
  result: AnalysisResult;
  type: ResolvedBusinessType;
  evidence: ScoringInput;
  datasetVersionIds: Array<{ id: string; usage: string }>;
  request: unknown;
}

/**
 * Hackathon mode (D-22, E-4): guests have no account, so analyses are stored under the single demo user.
 * Real ownership checks arrive with authentication in Phase 4.
 */
@Injectable()
export class GuestWorkspaceService {
  private readonly demoEmail: string;

  constructor(
    private readonly prisma: PrismaService,
    config: ConfigService,
  ) {
    this.demoEmail = config.get<string>('DEMO_USER_EMAIL') ?? 'demo@where2open.local';
  }

  async save({ result, type, evidence, datasetVersionIds, request }: SaveAnalysisArgs): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { email: this.demoEmail }, select: { id: true } });
    if (!user) throw new ApiError(503, 'demo_user_missing', 'The demo user is missing. Run the database seed.');

    await this.prisma.$transaction(async (tx) => {
      const profile =
        (await tx.businessProfile.findFirst({
          where: { userId: user.id, categoryId: type.categoryId, name: WORKSPACE_NAME, deletedAt: null },
          select: { id: true },
        })) ??
        (await tx.businessProfile.create({
          data: { userId: user.id, categoryId: type.categoryId, name: WORKSPACE_NAME },
          select: { id: true },
        }));

      const project =
        (await tx.researchProject.findFirst({
          where: { userId: user.id, businessProfileId: profile.id, name: WORKSPACE_NAME, deletedAt: null },
          select: { id: true },
        })) ??
        (await tx.researchProject.create({
          data: { userId: user.id, businessProfileId: profile.id, name: WORKSPACE_NAME },
          select: { id: true },
        }));

      const search =
        (await tx.discoverySearch.findFirst({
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

  private async insertAnalysis(
    tx: Prisma.TransactionClient,
    searchId: string,
    { result, type, evidence, datasetVersionIds, request }: SaveAnalysisArgs,
    run?: { analysisRunId: string; rank: number },
  ): Promise<void> {
      const candidate = await tx.$queryRaw<{ id: string }[]>`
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
          dataStatus: f.status === 'ok' ? ('available' as const) : ('missing' as const),
          calculationDetails: { raw: f.raw, flags: f.flags, missingReason: f.missingReason } as Prisma.InputJsonValue,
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
          risks: FACTOR_KEYS.filter((k) => result.factors[k].score !== null && (result.factors[k].score as number) < 45),
          limitations: result.warnings.map((w) => w.message),
          inputSnapshot: { request, evidence, weights: result.weights, result } as unknown as Prisma.InputJsonValue,
          completedAt: new Date(),
          factors: { create: factorRows },
          datasetReferences: {
            create: datasetVersionIds.map((d) => ({ datasetVersionId: d.id, usageDescription: d.usage })),
          },
        },
      });
  }

  /** Stores one top site of an analysis run under the run's owner. */
  async saveForRun(args: SaveAnalysisArgs, owner: { runId: string; searchId: string; rank: number }): Promise<void> {
    await this.prisma.$transaction((tx) => this.insertAnalysis(tx, owner.searchId, args, { analysisRunId: owner.runId, rank: owner.rank }));
  }

  /** An analysis that belongs to one of the user's runs. Anyone else gets null, as if it did not exist. */
  async findForUser(id: string, userId: string): Promise<AnalysisResult | null> {
    const row = await this.prisma.locationAnalysis.findFirst({ where: { id, run: { userId, deletedAt: null } }, select: { inputSnapshot: true } });
    const snapshot = row?.inputSnapshot as { result?: AnalysisResult } | null | undefined;
    return snapshot?.result ?? null;
  }

  /** Removes what a run stored, so a retried run starts clean. */
  async deleteRunOutputs(runId: string, searchId: string | null): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.locationAnalysis.deleteMany({ where: { analysisRunId: runId } });
      if (searchId) await tx.candidateLocation.deleteMany({ where: { discoverySearchId: searchId } });
    });
  }

  async find(id: string): Promise<AnalysisResult | null> {
    const row = await this.prisma.locationAnalysis.findFirst({ where: { id, analysisRunId: null }, select: { inputSnapshot: true } });
    const snapshot = row?.inputSnapshot as { result?: AnalysisResult } | null | undefined;
    return snapshot?.result ?? null;
  }

  /** Demo candidates, best known by their label prefix. Sorted by label so the pin letters are stable. */
  async listDemo(): Promise<AnalysisResult[]> {
    const rows = await this.prisma.locationAnalysis.findMany({
      where: { candidate: { label: { startsWith: DEMO_LABEL_PREFIX } } },
      select: { inputSnapshot: true, candidate: { select: { label: true } } },
    });
    return rows
      .flatMap((r) => {
        const result = (r.inputSnapshot as { result?: AnalysisResult } | null)?.result;
        return result ? [{ label: r.candidate.label ?? '', result }] : [];
      })
      .sort((a, b) => a.label.localeCompare(b.label))
      .map((r) => r.result);
  }

  /** Removes the demo candidates, the comparisons that used them and nothing else. */
  async deleteDemo(): Promise<{ analyses: number; comparisons: number }> {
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

  /** The same as findMany, but for analyses that belong to the user's own runs. Anyone else's are simply not found. */
  async findManyForUser(ids: string[], userId: string): Promise<StoredAnalysis[]> {
    const rows = await this.prisma.locationAnalysis.findMany({
      where: { id: { in: ids }, run: { userId, deletedAt: null } },
      select: {
        id: true,
        candidateLocationId: true,
        inputSnapshot: true,
        search: { select: { projectId: true, userId: true, businessProfileId: true } },
      },
    });
    return rows.flatMap((r) => {
      const result = (r.inputSnapshot as { result?: AnalysisResult } | null)?.result;
      return result
        ? [{ result, candidateLocationId: r.candidateLocationId, projectId: r.search.projectId, userId: r.search.userId, businessProfileId: r.search.businessProfileId }]
        : [];
    });
  }

  async findMany(ids: string[]): Promise<StoredAnalysis[]> {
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
      const result = (r.inputSnapshot as { result?: AnalysisResult } | null)?.result;
      return result
        ? [{ result, candidateLocationId: r.candidateLocationId, projectId: r.search.projectId, userId: r.search.userId, businessProfileId: r.search.businessProfileId }]
        : [];
    });
  }
}
