import { areaSelection } from '@where2open/contracts';
import { checkSelection } from '../coverage/area-selection.js';
import { Injectable } from '@nestjs/common';
import {
  MAX_REPORTS_PER_RUN,
  MAX_SHARES_PER_REPORT,
  type CatchmentView,
  type CreatedShare,
  type DraftInputs,
  type ReportData,
  type ReportShareView,
  type ReportSummary,
  type RunKind,
  type RunSummary,
  type SharedReportView,
  type SiteAreaView,
} from '@where2open/contracts';
import { AnalysisService } from '../analysis/analysis.service.js';
import { AreasService } from '../areas/areas.service.js';
import type { AnalysisResult } from '../analysis/analysis.types.js';
import { EntitlementService } from '../billing/entitlement.service.js';
import { ApiError } from '../common/api-error.js';
import { KeyedLock } from '../common/gate.js';
import { Prisma } from '../generated/prisma/client.js';
import { hashToken, issueToken } from '../identity/tokens.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { reportCsv } from './report-csv.js';
import { buildReportData, type SiteInput } from './report-model.js';
import { renderReportPdf } from './report-pdf.js';

const CATCHMENT_PARALLEL = 3;

export interface Download {
  filename: string;
  contentType: string;
  body: Buffer | string;
}

const slug = (text: string) =>
  text
    .normalize('NFKD')
    .replace(/[^\x20-\x7E]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'analysis';

/**
 * Versioned reports of finished analyses. A report is a frozen copy of the numbers at the time it was made, so it
 * never changes when data or weights change later. Every method here is scoped to the signed-in user.
 */
@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly analysis: AnalysisService,
    private readonly entitlements: EntitlementService,
    private readonly areas: AreasService,
  ) {}

  /** The sangkat of each site, for the area block. A site whose area cannot be worked out simply has none; the report is never blocked by it. */
  private async areasFor(stored: Array<{ id: string; result: AnalysisResult }>): Promise<Map<string, SiteAreaView | null>> {
    const out = new Map<string, SiteAreaView | null>();
    for (let i = 0; i < stored.length; i += CATCHMENT_PARALLEL) {
      const part = stored.slice(i, i + CATCHMENT_PARALLEL);
      const views = await Promise.all(
        part.map((s) => this.areas.atPoint(s.result.location, s.result.businessType.id, s.result.businessType.name).catch(() => null)),
      );
      part.forEach((s, k) => out.set(s.id, views[k]));
    }
    return out;
  }

  private async catchmentsFor(ids: string[], userId: string): Promise<Map<string, CatchmentView[]>> {
    const out = new Map<string, CatchmentView[]>();
    for (let i = 0; i < ids.length; i += CATCHMENT_PARALLEL) {
      const part = ids.slice(i, i + CATCHMENT_PARALLEL);
      const results = await Promise.all(part.map((id) => this.analysis.catchments(id, userId)));
      part.forEach((id, k) => out.set(id, results[k]));
    }
    return out;
  }

  async create(userId: string, runId: string): Promise<ReportSummary> {
    const run = await this.prisma.analysisRun.findFirst({
      where: { id: runId, userId, deletedAt: null },
      include: { business: { include: { category: { select: { name: true } } } } },
    });
    if (!run) throw new ApiError(404, 'run_not_found', 'Analysis not found.');
    if (run.status !== 'done') throw new ApiError(409, 'run_not_ready', 'Only a finished analysis can have a report.');

    const rows = await this.prisma.locationAnalysis.findMany({
      where: { analysisRunId: runId, rank: { gte: 0, lt: 100 } },
      orderBy: { rank: 'asc' },
      select: { id: true, rank: true, inputSnapshot: true },
    });
    const stored = rows.flatMap((r) => {
      const result = (r.inputSnapshot as { result?: AnalysisResult } | null)?.result;
      return result && r.rank !== null ? [{ id: r.id, rank: r.rank, result }] : [];
    });
    if (stored.length === 0) throw new ApiError(409, 'run_not_ready', 'This analysis has no sites to report on.');
    const catchments = await this.catchmentsFor(stored.map((s) => s.id), userId);
    const siteAreas = await this.areasFor(stored);

    const inputs = run.inputs as DraftInputs;
    const selection = areaSelection(inputs.area);
    const districtNames = await checkSelection(this.prisma, selection);
    const district = districtNames.length
      ? { name: districtNames.join(', ') + (selection.sangkatPcodes.length ? ` (narrowed to ${selection.sangkatPcodes.length} sangkats)` : '') }
      : null;
    const toInput = (s: (typeof stored)[number]): SiteInput => ({
      rank: s.rank,
      label: s.rank === 0 ? 'Your location' : `Site #${s.rank}`,
      result: s.result,
      catchments: catchments.get(s.id) ?? [],
      area: siteAreas.get(s.id) ?? null,
    });

    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM analysis_runs WHERE id = ${runId}::uuid FOR UPDATE`;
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
          kind: run.kind as RunKind,
          createdAt: run.createdAt,
          completedAt: run.completedAt,
          summary: run.summary as RunSummary,
          inputs,
        },
        districtName: district?.name ?? null,
        yourLocation: stored.filter((s) => s.rank === 0).map(toInput)[0] ?? null,
        sites: stored.filter((s) => s.rank > 0).map(toInput),
      });
      const row = await tx.report.create({
        data: { userId, runId, version, title: data.title, data: data as unknown as Prisma.InputJsonValue },
      });
      return { id: row.id, runId, runName: run.name, version, title: row.title, createdAt: row.createdAt.toISOString(), siteCount: data.sites.length, activeShares: 0 };
    });
  }

  async list(userId: string, runId?: string): Promise<ReportSummary[]> {
    const rows = await this.prisma.report.findMany({
      where: { userId, run: { deletedAt: null }, ...(runId ? { runId } : {}) },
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
      siteCount: (r.data as unknown as ReportData).sites.length,
      activeShares: r.shares.length,
    }));
  }

  private async owned(userId: string, id: string) {
    const row = await this.prisma.report.findFirst({ where: { id, userId, run: { deletedAt: null } } });
    if (!row) throw new ApiError(404, 'report_not_found', 'Report not found.');
    return row;
  }

  async get(userId: string, id: string): Promise<ReportData> {
    return (await this.owned(userId, id)).data as unknown as ReportData;
  }

  private fileBase(data: ReportData): string {
    return `where2open-${slug(data.run.name)}-v${data.version}`;
  }

  async pdf(userId: string, id: string): Promise<Download> {
    const data = await this.get(userId, id);
    return { filename: `${this.fileBase(data)}.pdf`, contentType: 'application/pdf', body: await renderReportPdf(data) };
  }

  async csv(userId: string, id: string): Promise<Download> {
    const data = await this.get(userId, id);
    return { filename: `${this.fileBase(data)}.csv`, contentType: 'text/csv; charset=utf-8', body: reportCsv(data) };
  }

  async remove(userId: string, id: string): Promise<void> {
    const result = await this.prisma.report.deleteMany({ where: { id, userId } });
    if (result.count === 0) throw new ApiError(404, 'report_not_found', 'Report not found.');
  }

  /** Sharing is a paid-plan feature (D-35). The link needs a signed-in viewer; the token is shown once and only its hash is kept. */
  private readonly sharing = new KeyedLock();

  createShare(userId: string, reportId: string): Promise<CreatedShare> {
    return this.sharing.run(reportId, () => this.share(userId, reportId));
  }

  private async share(userId: string, reportId: string): Promise<CreatedShare> {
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

  async listShares(userId: string, reportId: string): Promise<ReportShareView[]> {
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

  async revokeShare(userId: string, reportId: string, shareId: string): Promise<void> {
    await this.owned(userId, reportId);
    const result = await this.prisma.reportShare.updateMany({ where: { id: shareId, reportId, revokedAt: null }, data: { revokedAt: new Date() } });
    if (result.count === 0) throw new ApiError(404, 'share_not_found', 'Link not found.');
  }

  private async sharedRow(token: string) {
    const share = await this.prisma.reportShare.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { report: { include: { user: { select: { fullName: true, isActive: true } }, run: { select: { deletedAt: true } } } } },
    });
    if (!share || share.revokedAt || !share.report.user.isActive || share.report.run.deletedAt) throw new ApiError(404, 'share_not_found', 'This link is not valid any more.');
    return share;
  }

  /** What a signed-in viewer sees: the frozen report and who shared it. No private notes are ever part of a report. */
  async viewShared(token: string): Promise<SharedReportView> {
    const share = await this.sharedRow(token);
    await this.prisma.reportShare.update({ where: { id: share.id }, data: { viewCount: { increment: 1 }, lastViewedAt: new Date() } });
    return { report: share.report.data as unknown as ReportData, sharedBy: share.report.user.fullName, sharedAt: share.createdAt.toISOString() };
  }

  async sharedPdf(token: string): Promise<Download> {
    const share = await this.sharedRow(token);
    const data = share.report.data as unknown as ReportData;
    return { filename: `${this.fileBase(data)}.pdf`, contentType: 'application/pdf', body: await renderReportPdf(data) };
  }
}
