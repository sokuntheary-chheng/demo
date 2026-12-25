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
import { MAX_REPORTS_PER_RUN, MAX_SHARES_PER_REPORT, } from '@where2open/contracts';
import { AnalysisService } from '../analysis/analysis.service.js';
import { AreasService } from '../areas/areas.service.js';
import { EntitlementService } from '../billing/entitlement.service.js';
import { ApiError } from '../common/api-error.js';
import { hashToken, issueToken } from '../identity/tokens.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { reportCsv } from './report-csv.js';
import { buildReportData } from './report-model.js';
import { renderReportPdf } from './report-pdf.js';
const CATCHMENT_PARALLEL = 3;
const slug = (text) => text
    .normalize('NFKD')
    .replace(/[^\x20-\x7E]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'analysis';
let ReportsService = class ReportsService {
    prisma;
    analysis;
    entitlements;
    areas;
    constructor(prisma, analysis, entitlements, areas) {
        this.prisma = prisma;
        this.analysis = analysis;
        this.entitlements = entitlements;
        this.areas = areas;
    }
    async areasFor(stored) {
        const out = new Map();
        for (let i = 0; i < stored.length; i += CATCHMENT_PARALLEL) {
            const part = stored.slice(i, i + CATCHMENT_PARALLEL);
            const views = await Promise.all(part.map((s) => this.areas.atPoint(s.result.location, s.result.businessType.id, s.result.businessType.name).catch(() => null)));
            part.forEach((s, k) => out.set(s.id, views[k]));
        }
        return out;
    }
    async catchmentsFor(ids, userId) {
        const out = new Map();
        for (let i = 0; i < ids.length; i += CATCHMENT_PARALLEL) {
            const part = ids.slice(i, i + CATCHMENT_PARALLEL);
            const results = await Promise.all(part.map((id) => this.analysis.catchments(id, userId)));
            part.forEach((id, k) => out.set(id, results[k]));
        }
        return out;
    }
    async create(userId, runId) {
        const run = await this.prisma.analysisRun.findFirst({
            where: { id: runId, userId, deletedAt: null },
            include: { business: { include: { category: { select: { name: true } } } } },
        });
        if (!run)
            throw new ApiError(404, 'run_not_found', 'Analysis not found.');
        if (run.status !== 'done')
            throw new ApiError(409, 'run_not_ready', 'Only a finished analysis can have a report.');
        const rows = await this.prisma.locationAnalysis.findMany({
            where: { analysisRunId: runId, rank: { gte: 0, lt: 100 } },
            orderBy: { rank: 'asc' },
            select: { id: true, rank: true, inputSnapshot: true },
        });
        const stored = rows.flatMap((r) => {
            const result = r.inputSnapshot?.result;
            return result && r.rank !== null ? [{ id: r.id, rank: r.rank, result }] : [];
        });
        if (stored.length === 0)
            throw new ApiError(409, 'run_not_ready', 'This analysis has no sites to report on.');
        const catchments = await this.catchmentsFor(stored.map((s) => s.id), userId);
        const siteAreas = await this.areasFor(stored);
        const inputs = run.inputs;
        const selection = areaSelection(inputs.area);
        const districtNames = await checkSelection(this.prisma, selection);
        const district = districtNames.length
            ? { name: districtNames.join(', ') + (selection.sangkatPcodes.length ? ` (narrowed to ${selection.sangkatPcodes.length} sangkats)` : '') }
            : null;
        const toInput = (s) => ({
            rank: s.rank,
            label: s.rank === 0 ? 'Your location' : `Site #${s.rank}`,
            result: s.result,
            catchments: catchments.get(s.id) ?? [],
            area: siteAreas.get(s.id) ?? null,
        });
        return this.prisma.$transaction(async (tx) => {
            await tx.$queryRaw `SELECT id FROM analysis_runs WHERE id = ${runId}::uuid FOR UPDATE`;
            const latest = await tx.report.aggregate({ where: { runId }, _max: { version: true }, _count: { _all: true } });
            if (latest._count._all >= MAX_REPORTS_PER_RUN) {
                throw new ApiError(409, 'report_limit', `You can keep up to ${MAX_REPORTS_PER_RUN} reports for one analysis. Delete an old one first.`);
            }
            const version = (latest._max.version ?? 0) + 1;
            const data = buildReportData({
                version,
                now: new Date(),
                business: { name: run.business.name, type: run.business.category.name, description: run.business.description },
                run: {
                    id: run.id,
                    name: run.name,
                    kind: run.kind,
                    createdAt: run.createdAt,
                    completedAt: run.completedAt,
                    summary: run.summary,
                    inputs,
                },
                districtName: district?.name ?? null,
                yourLocation: stored.filter((s) => s.rank === 0).map(toInput)[0] ?? null,
                sites: stored.filter((s) => s.rank > 0).map(toInput),
            });
            const row = await tx.report.create({
                data: { userId, runId, version, title: data.title, data: data },
            });
            return { id: row.id, runId, runName: run.name, version, title: row.title, createdAt: row.createdAt.toISOString(), siteCount: data.sites.length, activeShares: 0 };
        });
    }
    async list(userId, runId) {
        const rows = await this.prisma.report.findMany({
            where: { userId, ...(runId ? { runId } : {}) },
            orderBy: { createdAt: 'desc' },
            take: 100,
            select: {
                id: true,
                runId: true,
                version: true,
                title: true,
                createdAt: true,
                data: true,
                run: { select: { name: true } },
                shares: { where: { revokedAt: null }, select: { id: true } },
            },
        });
        return rows.map((r) => ({
            id: r.id,
            runId: r.runId,
            runName: r.run.name,
            version: r.version,
            title: r.title,
            createdAt: r.createdAt.toISOString(),
            siteCount: r.data.sites.length,
            activeShares: r.shares.length,
        }));
    }
    async owned(userId, id) {
        const row = await this.prisma.report.findFirst({ where: { id, userId } });
        if (!row)
            throw new ApiError(404, 'report_not_found', 'Report not found.');
        return row;
    }
    async get(userId, id) {
        return (await this.owned(userId, id)).data;
    }
    fileBase(data) {
        return `where2open-${slug(data.run.name)}-v${data.version}`;
    }
    async pdf(userId, id) {
        const data = await this.get(userId, id);
        return { filename: `${this.fileBase(data)}.pdf`, contentType: 'application/pdf', body: await renderReportPdf(data) };
    }
    async csv(userId, id) {
        const data = await this.get(userId, id);
        return { filename: `${this.fileBase(data)}.csv`, contentType: 'text/csv; charset=utf-8', body: reportCsv(data) };
    }
    async remove(userId, id) {
        const result = await this.prisma.report.deleteMany({ where: { id, userId } });
        if (result.count === 0)
            throw new ApiError(404, 'report_not_found', 'Report not found.');
    }
    async createShare(userId, reportId) {
        await this.owned(userId, reportId);
        const entitlement = await this.entitlements.entitlementFor(userId);
        if (entitlement.plan.code === 'free') {
            throw new ApiError(403, 'plan_required', 'Sharing a report needs a paid plan.', { plan: entitlement.plan.code });
        }
        const active = await this.prisma.reportShare.count({ where: { reportId, revokedAt: null } });
        if (active >= MAX_SHARES_PER_REPORT) {
            throw new ApiError(409, 'share_limit', `A report can have up to ${MAX_SHARES_PER_REPORT} active links. Revoke one first.`);
        }
        const { token, hash } = issueToken();
        const share = await this.prisma.reportShare.create({ data: { reportId, tokenHash: hash }, select: { id: true } });
        return { id: share.id, token, path: `/shared/${token}` };
    }
    async listShares(userId, reportId) {
        await this.owned(userId, reportId);
        const rows = await this.prisma.reportShare.findMany({ where: { reportId }, orderBy: { createdAt: 'desc' } });
        return rows.map((s) => ({
            id: s.id,
            createdAt: s.createdAt.toISOString(),
            revokedAt: s.revokedAt?.toISOString() ?? null,
            viewCount: s.viewCount,
            lastViewedAt: s.lastViewedAt?.toISOString() ?? null,
        }));
    }
    async revokeShare(userId, reportId, shareId) {
        await this.owned(userId, reportId);
        const result = await this.prisma.reportShare.updateMany({ where: { id: shareId, reportId, revokedAt: null }, data: { revokedAt: new Date() } });
        if (result.count === 0)
            throw new ApiError(404, 'share_not_found', 'Link not found.');
    }
    async sharedRow(token) {
        const share = await this.prisma.reportShare.findUnique({
            where: { tokenHash: hashToken(token) },
            include: { report: { include: { user: { select: { fullName: true, isActive: true } } } } },
        });
        if (!share || share.revokedAt || !share.report.user.isActive)
            throw new ApiError(404, 'share_not_found', 'This link is not valid any more.');
        return share;
    }
    async viewShared(token) {
        const share = await this.sharedRow(token);
        await this.prisma.reportShare.update({ where: { id: share.id }, data: { viewCount: { increment: 1 }, lastViewedAt: new Date() } });
        return { report: share.report.data, sharedBy: share.report.user.fullName, sharedAt: share.createdAt.toISOString() };
    }
    async sharedPdf(token) {
        const share = await this.sharedRow(token);
        const data = share.report.data;
        return { filename: `${this.fileBase(data)}.pdf`, contentType: 'application/pdf', body: await renderReportPdf(data) };
    }
};
ReportsService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [PrismaService,
        AnalysisService,
        EntitlementService,
        AreasService])
], ReportsService);
export { ReportsService };
//# sourceMappingURL=reports.service.js.map