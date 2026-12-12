import { Injectable } from '@nestjs/common';
import type { SavedSiteView } from '@where2open/contracts';
import { ApiError } from '../common/api-error.js';
import { PrismaService } from '../prisma/prisma.service.js';

/** A site the user keeps, with a private note. Only the owner of the run it came from can see or change it. */
@Injectable()
export class SavedService {
  constructor(private readonly prisma: PrismaService) {}

  private async locate(userId: string, analysisId: string) {
    const row = await this.prisma.locationAnalysis.findFirst({
      where: { id: analysisId, run: { userId } },
      select: { id: true, candidateLocationId: true, search: { select: { projectId: true } } },
    });
    if (!row) throw new ApiError(404, 'analysis_not_found', 'No analysis with that id.');
    return { analysisId: row.id, candidateLocationId: row.candidateLocationId, projectId: row.search.projectId };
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
