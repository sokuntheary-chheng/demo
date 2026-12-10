import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { GuestWorkspaceService } from '../analysis/guest-workspace.service.js';
import { ApiError } from '../common/api-error.js';
import { parseOrThrow } from '../common/zod.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { checkCompatible, compareAnalyses, type ComparisonBody } from './compare.js';

const createSchema = z.object({
  analysisIds: z.array(z.string().uuid()).min(2).max(4).refine((ids) => new Set(ids).size === ids.length, 'analysisIds must be unique'),
  name: z.string().trim().min(1).max(200).optional(),
});
const idSchema = z.string().uuid();

export interface ComparisonResult extends ComparisonBody {
  id: string;
  createdAt: string;
  name: string | null;
}

@Injectable()
export class ComparisonsService {
  constructor(
    private readonly workspace: GuestWorkspaceService,
    private readonly prisma: PrismaService,
  ) {}

  async create(body: unknown): Promise<ComparisonResult> {
    const req = parseOrThrow(createSchema, body);
    const stored = await this.workspace.findMany(req.analysisIds);
    const found = new Set(stored.map((s) => s.result.id));
    const missing = req.analysisIds.filter((id) => !found.has(id));
    if (missing.length) throw new ApiError(404, 'analysis_not_found', 'Some analyses were not found.', { missing });

    const ordered = req.analysisIds.map((id) => stored.find((s) => s.result.id === id)!);
    const analyses = ordered.map((s) => s.result);
    const compat = checkCompatible(analyses);
    if (!compat.ok) throw new ApiError(422, compat.code, compat.message);

    const body_ = compareAnalyses(analyses);
    const result: ComparisonResult = { id: randomUUID(), createdAt: new Date().toISOString(), name: req.name ?? null, ...body_ };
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
    const parsed = parseOrThrow(idSchema, id);
    const row = await this.prisma.locationComparison.findUnique({ where: { id: parsed }, select: { comparisonContext: true } });
    if (!row) throw new ApiError(404, 'comparison_not_found', 'No comparison with that id.');
    return row.comparisonContext as unknown as ComparisonResult;
  }
}
