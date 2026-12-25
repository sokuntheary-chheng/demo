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
import { ApiError } from '../common/api-error.js';
import { PrismaService } from '../prisma/prisma.service.js';
let SavedService = class SavedService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async locate(userId, analysisId) {
        const row = await this.prisma.locationAnalysis.findFirst({
            where: { id: analysisId, run: { userId } },
            select: { id: true, candidateLocationId: true, search: { select: { projectId: true } } },
        });
        if (!row)
            throw new ApiError(404, 'analysis_not_found', 'No analysis with that id.');
        return { analysisId: row.id, candidateLocationId: row.candidateLocationId, projectId: row.search.projectId };
    }
    async list(userId) {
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
            const result = a?.inputSnapshot?.result;
            if (!a || !a.analysisRunId || !result)
                return [];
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
    async get(userId, analysisId) {
        const at = await this.locate(userId, analysisId);
        const saved = await this.prisma.savedLocation.findFirst({ where: { projectId: at.projectId, candidateLocationId: at.candidateLocationId } });
        return { saved: saved !== null, note: saved?.notes ?? null };
    }
    async save(userId, analysisId, note) {
        const at = await this.locate(userId, analysisId);
        const existing = await this.prisma.savedLocation.findFirst({ where: { projectId: at.projectId, candidateLocationId: at.candidateLocationId } });
        if (existing) {
            await this.prisma.savedLocation.update({ where: { id: existing.id }, data: { notes: note || null, locationAnalysisId: at.analysisId } });
        }
        else {
            await this.prisma.savedLocation.create({
                data: { projectId: at.projectId, candidateLocationId: at.candidateLocationId, locationAnalysisId: at.analysisId, notes: note || null },
            });
        }
        return this.get(userId, analysisId);
    }
    async remove(userId, analysisId) {
        const at = await this.locate(userId, analysisId);
        await this.prisma.savedLocation.deleteMany({ where: { projectId: at.projectId, candidateLocationId: at.candidateLocationId } });
    }
};
SavedService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [PrismaService])
], SavedService);
export { SavedService };
//# sourceMappingURL=saved.service.js.map