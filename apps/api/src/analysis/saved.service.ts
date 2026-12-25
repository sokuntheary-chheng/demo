import { Injectable } from '@nestjs/common';
import type { SavedItemView, SavedSiteView } from '@where2open/contracts';
import type { AnalysisResult } from './analysis.types.js';
import { ApiError } from '../common/api-error.js';
import { PrismaService } from '../prisma/prisma.service.js';

/** A site the user keeps, with a private note. Only the owner of the run it came from can see or change it. */
@Injectable()
export class SavedService {
  constructor(private readonly prisma: PrismaService) {}

  private async locate(userId: string, analysisId: string) {
    const row = await this.prisma.locationAnalysis.findFirst({
      where: { id: analysisId, run: { userId, deletedAt: null } },
      select: { id: true, candidateLocationId: true, search: { select: { projectId: true } } },
    });
    if (!row) throw new ApiError(404, 'analysis_not_found', 'No analysis with that id.');
    return { analysisId: row.id, candidateLocationId: row.candidateLocationId, projectId: row.search.projectId };
  }

  /** Everything the user has saved, newest first, with the analysis it came from. */
  async list(userId: string): Promise<SavedItemView[]> {
    const rows = await this.prisma.savedLocation.findMany({
      where: { project: { userId }, locationAnalysis: { analysisRunId: { not: null }, run: { userId, deletedAt: null } } },
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: {
        notes: true,
        createdAt: true,
        locationAnalysis: {
          select: { id: true, rank: true, overallScore: true, confidenceLevel: true, analysisRunId: true, inputSnapshot: true, run: { select: { name: true } } },
        },
      },
    });
    return rows.flatMap((r) => {
      const a = r.locationAnalysis;
      const result = (a?.inputSnapshot as { result?: AnalysisResult } | null)?.result;
      if (!a || !a.analysisRunId || !result) return [];
      return [
        {
          analysisId: a.id,
          runId: a.analysisRunId,
          runName: a.run?.name ?? '',
          rank: a.rank,
          label: result.label ?? null,
          businessType: result.businessType.name,
          khan: result.khan?.name ?? null,
          lng: result.location.lng,
          lat: result.location.lat,
          score: a.overallScore === null ? null : Number(a.overallScore),
          confidence: a.confidenceLevel,
          note: r.notes,
          savedAt: r.createdAt.toISOString(),
        },
      ];
    });
  }

  async get(userId: string, analysisId: string): Promise<SavedSiteView> {
    const at = await this.locate(userId, analysisId);
    const saved = await this.prisma.savedLocation.findFirst({ where: { projectId: at.projectId, candidateLocationId: at.candidateLocationId } });
    return { saved: saved !== null, note: saved?.notes ?? null };
  }

  async save(userId: string, analysisId: string, note?: string): Promise<SavedSiteView> {
    const at = await this.locate(userId, analysisId);
    const existing = await this.prisma.savedLocation.findFirst({ where: { projectId: at.projectId, candidateLocationId: at.candidateLocationId } });
    if (existing) {
      await this.prisma.savedLocation.update({ where: { id: existing.id }, data: { notes: note || null, locationAnalysisId: at.analysisId } });
    } else {
      await this.prisma.savedLocation.create({
        data: { projectId: at.projectId, candidateLocationId: at.candidateLocationId, locationAnalysisId: at.analysisId, notes: note || null },
      });
    }
    return this.get(userId, analysisId);
  }

  async remove(userId: string, analysisId: string): Promise<void> {
    const at = await this.locate(userId, analysisId);
    await this.prisma.savedLocation.deleteMany({ where: { projectId: at.projectId, candidateLocationId: at.candidateLocationId } });
  }
}
