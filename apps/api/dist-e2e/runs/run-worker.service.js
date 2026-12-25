var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var RunWorker_1;
import { areaSelection } from '@where2open/contracts';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DEFAULT_CELL_M, MIN_SITE_SPACING_M, TOP_SITES } from '@where2open/contracts';
import { FACTOR_KEYS } from '@where2open/scoring';
import { DEFAULT_RADIUS_M } from '@where2open/scoring';
import { AnalysisService } from '../analysis/analysis.service.js';
import { GuestWorkspaceService } from '../analysis/guest-workspace.service.js';
import { distanceM, selectSpaced } from '../candidates/spacing.js';
import { CandidatesService } from '../candidates/candidates.service.js';
import { BusinessTypesService } from '../catalog/business-types.service.js';
import { positiveInt } from '../common/env.js';
import { EntitlementService } from '../billing/entitlement.service.js';
import { CoverageService } from '../coverage/coverage.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { DatasetRepository } from '../spatial/dataset.repository.js';
import { DATASET } from '../spatial/datasets.js';
import { factorLists, perTenThousand } from './existing.js';
import { RunCellsRepository } from './run-cells.repository.js';
import { RunScorer } from './run-scorer.js';
import { typeForRun } from './run-type.js';
import { USAGE } from './usage.js';
export class RunFailure extends Error {
    code;
    constructor(code) {
        super(code);
        this.code = code;
    }
}
class RunCancelled extends Error {
}
class RunAborted extends Error {
}
const PROGRESS = {
    grid: [2, 8],
    evidence: [8, 68],
    score: [68, 78],
    rank: [78, 84],
    details: [84, 98],
};
let RunWorker = RunWorker_1 = class RunWorker {
    prisma;
    config;
    types;
    datasets;
    candidates;
    coverage;
    scorer;
    cellAreas;
    analysis;
    workspace;
    entitlements;
    notifications;
    logger = new Logger(RunWorker_1.name);
    timers = [];
    active = 0;
    paused = false;
    concurrency;
    stallMs;
    constructor(prisma, config, types, datasets, candidates, coverage, scorer, cellAreas, analysis, workspace, entitlements, notifications) {
        this.prisma = prisma;
        this.config = config;
        this.types = types;
        this.datasets = datasets;
        this.candidates = candidates;
        this.coverage = coverage;
        this.scorer = scorer;
        this.cellAreas = cellAreas;
        this.analysis = analysis;
        this.workspace = workspace;
        this.entitlements = entitlements;
        this.notifications = notifications;
        this.concurrency = positiveInt(config.get('RUN_WORKER_CONCURRENCY'), 1);
        this.stallMs = positiveInt(config.get('RUN_STALL_SECONDS'), 120) * 1000;
    }
    onApplicationBootstrap() {
        if (this.config.get('RUN_WORKER_ENABLED') === 'false')
            return;
        const poll = positiveInt(this.config.get('RUN_POLL_MS'), 2000);
        this.timers.push(setInterval(() => this.guard(() => this.tick()), poll), setInterval(() => this.guard(() => this.reap()), 30_000));
        this.logger.log(`Run worker started (concurrency ${this.concurrency})`);
    }
    guard(job) {
        job().then(() => {
            if (!this.paused)
                return;
            this.paused = false;
            this.logger.log('Run worker resumed: the database answers again');
        }, (error) => {
            if (this.paused)
                return;
            this.paused = true;
            this.logger.warn(`Run worker paused, it retries on the next poll: ${error instanceof Error ? error.message : String(error)}`);
        });
    }
    onModuleDestroy() {
        for (const t of this.timers)
            clearInterval(t);
    }
    async tick() {
        let processed = 0;
        while (this.active < this.concurrency) {
            const id = await this.claim();
            if (!id)
                break;
            this.active++;
            processed++;
            void this.execute(id)
                .catch((error) => this.logger.error(`Run ${id} stopped: ${error instanceof Error ? error.message : String(error)}`))
                .finally(() => this.active--);
        }
        return processed;
    }
    async runNext() {
        const id = await this.claim();
        if (id)
            await this.execute(id);
        return id;
    }
    async claim() {
        const rows = await this.prisma.$queryRaw `
      UPDATE analysis_runs SET status = 'running', started_at = now(), heartbeat_at = now(), attempts = attempts + 1,
                               stage = 'grid', progress = 1
       WHERE id = (
         SELECT id FROM analysis_runs
          WHERE status = 'queued' AND deleted_at IS NULL AND cancel_requested = false
          ORDER BY created_at
          FOR UPDATE SKIP LOCKED
          LIMIT 1)
      RETURNING id::text AS id`;
        return rows[0]?.id ?? null;
    }
    async reap(now = new Date()) {
        const cutoff = new Date(now.getTime() - this.stallMs);
        const stalled = await this.prisma.analysisRun.findMany({
            where: { status: 'running', heartbeatAt: { lt: cutoff } },
            select: { id: true, attempts: true },
        });
        for (const run of stalled) {
            if (run.attempts < 2) {
                await this.prisma.analysisRun.updateMany({
                    where: { id: run.id, status: 'running', heartbeatAt: { lt: cutoff } },
                    data: { status: 'queued', stage: null, progress: 0 },
                });
                this.logger.warn(`Run ${run.id} stalled and was queued again`);
            }
            else {
                await this.finishFailed(run.id, 'stalled');
            }
        }
    }
    async execute(id) {
        const run = await this.prisma.analysisRun.findUnique({ where: { id }, include: { business: { include: { category: true } } } });
        if (!run)
            return;
        try {
            await this.process(run);
        }
        catch (error) {
            if (error instanceof RunAborted) {
                this.logger.warn(`Run ${run.id} was taken over; this worker stopped`);
            }
            else if (error instanceof RunCancelled) {
                await this.finishCancelled(run.id);
            }
            else if (error instanceof RunFailure) {
                await this.finishFailed(run.id, error.code);
            }
            else {
                this.logger.error(`Run ${run.id} failed`, error instanceof Error ? error.stack : String(error));
                await this.finishFailed(run.id, 'internal_error');
            }
        }
    }
    async progress(runId, stage, percent) {
        const row = await this.prisma.analysisRun.findUnique({ where: { id: runId }, select: { cancelRequested: true, status: true } });
        if (!row || row.status !== 'running')
            throw new RunAborted();
        if (row.cancelRequested)
            throw new RunCancelled();
        await this.prisma.analysisRun.updateMany({
            where: { id: runId, status: 'running' },
            data: { stage, progress: Math.round(percent), heartbeatAt: new Date() },
        });
    }
    async process(run) {
        const inputs = run.inputs;
        const radiusM = inputs.preferences?.radiusM ?? DEFAULT_RADIUS_M;
        const selection = areaSelection(inputs.area);
        const area = { districtIds: selection.districtIds, sangkatPcodes: selection.sangkatPcodes };
        const evaluate = run.kind === 'evaluate';
        const existingAt = inputs.existingLocation;
        if (evaluate && !existingAt)
            throw new RunFailure('no_location');
        const [from, to] = [PROGRESS.grid[0], PROGRESS.grid[1]];
        await this.progress(run.id, 'grid', from);
        const type = typeForRun(await this.types.resolve(run.business.category.slug), inputs);
        const current = await this.datasets.current();
        const khans = current.get(DATASET.khans);
        if (!khans || !current.get(DATASET.places) || !current.get(DATASET.population) || !current.get(DATASET.roads)) {
            throw new RunFailure('datasets_missing');
        }
        const [grid, cells, coverage] = await Promise.all([
            this.candidates.preview({ ...area, cellM: DEFAULT_CELL_M }),
            this.candidates.cells({ ...area, cellM: DEFAULT_CELL_M }),
            this.coverage.coverage({ ...area, businessTypeId: run.business.category.slug }),
        ]);
        if (cells.length === 0)
            throw new RunFailure('no_candidates');
        await this.progress(run.id, 'grid', to);
        const [evFrom, evTo] = PROGRESS.evidence;
        const scored = await this.scorer.scoreCells(cells, type, radiusM, current, {
            onChunk: (done, total) => this.progress(run.id, 'evidence', evFrom + ((evTo - evFrom) * done) / total),
        });
        await this.progress(run.id, 'score', PROGRESS.score[1]);
        const ranked = scored.filter((c) => c.score !== null);
        if (ranked.length === 0)
            throw new RunFailure('no_scores');
        await this.progress(run.id, 'rank', PROGRESS.rank[0]);
        await this.prisma.runCell.deleteMany({ where: { runId: run.id } });
        for (let i = 0; i < scored.length; i += 1000) {
            await this.prisma.runCell.createMany({
                data: scored.slice(i, i + 1000).map((c) => ({
                    runId: run.id,
                    cellIndex: c.index,
                    lng: c.lng,
                    lat: c.lat,
                    ...c.values,
                    score: c.score,
                    ...c.counts,
                })),
            });
        }
        await this.cellAreas.tag(run.id, khans.id, current.get(DATASET.sangkats)?.id ?? null);
        const pool = existingAt ? ranked.filter((c) => distanceM(c, existingAt) >= MIN_SITE_SPACING_M) : ranked;
        const top = selectSpaced(pool.map((c) => ({ lng: c.lng, lat: c.lat, score: c.score, index: c.index })), TOP_SITES, MIN_SITE_SPACING_M);
        await this.progress(run.id, 'rank', PROGRESS.rank[1]);
        const searchId = await this.ensureSearch(run, selection.districtIds.length === 1 ? selection.districtIds[0] : undefined, radiusM);
        await this.workspace.deleteRunOutputs(run.id, run.discoverySearchId);
        const [dFrom, dTo] = PROGRESS.details;
        let best = null;
        const topScores = [];
        let existing;
        if (evaluate && existingAt) {
            await this.progress(run.id, 'details', dFrom);
            const mine = await this.analysis.computeAt(existingAt, radiusM, type, current, khans.id, 'Your location');
            await this.workspace.saveForRun({
                result: mine.result,
                type,
                evidence: mine.evidence,
                datasetVersionIds: mine.used.map((d) => ({ id: d.id, usage: USAGE[d.name] ?? d.name })),
                request: { runId: run.id, rank: 0, ...existingAt, radiusM, businessTypeId: type.id },
            }, { runId: run.id, searchId, rank: 0 });
            const competitors = mine.evidence.competition.configured ? mine.evidence.competition.count : null;
            const lists = factorLists(Object.fromEntries(FACTOR_KEYS.map((k) => [k, mine.result.factors[k].score])));
            existing = {
                analysisId: mine.result.id,
                score: mine.result.total,
                confidence: mine.result.confidence,
                khan: mine.result.khan?.name ?? null,
                residents: mine.evidence.population === null ? null : Math.round(mine.evidence.population),
                competitors,
                competitorsPer10k: perTenThousand(competitors, mine.evidence.population),
                strengths: lists.strengths,
                weaknesses: lists.weaknesses,
                betterAlternatives: 0,
                bestAlternativeScore: null,
            };
        }
        for (const [i, site] of top.entries()) {
            await this.progress(run.id, 'details', dFrom + ((dTo - dFrom) * i) / top.length);
            const computed = await this.analysis.computeAt({ lng: site.lng, lat: site.lat }, radiusM, type, current, khans.id, `Site ${i + 1}`);
            await this.workspace.saveForRun({
                result: computed.result,
                type,
                evidence: computed.evidence,
                datasetVersionIds: computed.used.map((d) => ({ id: d.id, usage: USAGE[d.name] ?? d.name })),
                request: { runId: run.id, rank: i + 1, cellIndex: site.index, lng: site.lng, lat: site.lat, radiusM, businessTypeId: type.id },
            }, { runId: run.id, searchId, rank: i + 1 });
            if (computed.result.total !== null)
                topScores.push(computed.result.total);
            if (computed.result.total !== null && (best === null || computed.result.total > best))
                best = computed.result.total;
        }
        if (existing) {
            const scores = [...topScores];
            existing.betterAlternatives = scores.filter((s) => existing.score !== null && s > existing.score).length;
            existing.bestAlternativeScore = scores.length ? Math.max(...scores) : null;
            best = existing.score;
        }
        const summary = {
            ...(existing ? { existing } : {}),
            cells: { total: grid.total, water: grid.water, noRoad: grid.noRoad, kept: grid.kept, scored: ranked.length, dropped: scored.length - ranked.length },
            top: top.length,
            radiusM,
            weights: type.weights,
            coverage: coverage.level,
            datasets: [...current.values()].filter((d) => USAGE[d.name]).map((d) => d.name),
        };
        await this.finishDone(run, best, summary);
    }
    async ensureSearch(run, districtId, radiusM) {
        const project = (await this.prisma.researchProject.findFirst({
            where: { userId: run.userId, businessProfileId: run.businessProfileId, deletedAt: null },
            select: { id: true },
        })) ??
            (await this.prisma.researchProject.create({
                data: { userId: run.userId, businessProfileId: run.businessProfileId, name: run.business.name },
                select: { id: true },
            }));
        if (run.discoverySearchId)
            return run.discoverySearchId;
        const search = await this.prisma.discoverySearch.create({
            data: {
                projectId: project.id,
                userId: run.userId,
                businessProfileId: run.businessProfileId,
                geographicAreaId: districtId ?? null,
                searchName: run.name,
                radiusM,
                status: 'completed',
                startedAt: new Date(),
                completedAt: new Date(),
            },
            select: { id: true },
        });
        await this.prisma.analysisRun.update({ where: { id: run.id }, data: { discoverySearchId: search.id } });
        return search.id;
    }
    async finishDone(run, best, summary) {
        const moved = await this.prisma.analysisRun.updateMany({
            where: { id: run.id, status: 'running', cancelRequested: false },
            data: { status: 'done', stage: null, progress: 100, bestScore: best, summary: summary, completedAt: new Date(), errorMessage: null },
        });
        if (moved.count !== 1) {
            const now = await this.prisma.analysisRun.findUnique({ where: { id: run.id }, select: { cancelRequested: true } });
            throw now?.cancelRequested ? new RunCancelled() : new RunAborted();
        }
        if (run.usageRecordId)
            await this.entitlements.commit(run.usageRecordId);
        await this.notifications.create(run.userId, 'run_done', { name: run.name, bestScore: best }, { runId: run.id });
        await this.quotaNotices(run.userId);
    }
    async finishFailed(runId, code) {
        const run = await this.prisma.analysisRun.findUnique({ where: { id: runId }, select: { userId: true, name: true, usageRecordId: true, status: true } });
        if (!run || run.status === 'done')
            return;
        await this.prisma.analysisRun.updateMany({
            where: { id: runId, status: { in: ['running', 'queued'] } },
            data: { status: 'failed', stage: null, errorMessage: code, completedAt: new Date() },
        });
        if (run.usageRecordId)
            await this.entitlements.release(run.usageRecordId);
        await this.notifications.create(run.userId, 'run_failed', { name: run.name, code }, { runId });
    }
    async finishCancelled(runId) {
        const run = await this.prisma.analysisRun.findUnique({ where: { id: runId }, select: { userId: true, name: true, usageRecordId: true } });
        if (!run)
            return;
        await this.prisma.analysisRun.updateMany({
            where: { id: runId, status: { in: ['running', 'queued'] } },
            data: { status: 'cancelled', stage: null, completedAt: new Date() },
        });
        if (run.usageRecordId)
            await this.entitlements.release(run.usageRecordId);
        await this.notifications.create(run.userId, 'run_cancelled', { name: run.name }, { runId });
    }
    async quotaNotices(userId) {
        const entitlement = await this.entitlements.entitlementFor(userId);
        const quota = entitlement.plan.monthlyAnalysisQuota;
        if (quota === null)
            return;
        const usage = await this.entitlements.usage(userId, quota);
        const period = usage.periodStart;
        const type = usage.state === 'exhausted' ? 'quota_100' : usage.state === 'critical' ? 'quota_90' : usage.state === 'high' ? 'quota_70' : null;
        if (type)
            await this.notifications.create(userId, type, { used: usage.used, quota }, { dedupeKey: `${type}:${period}` });
    }
};
RunWorker = RunWorker_1 = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [PrismaService,
        ConfigService,
        BusinessTypesService,
        DatasetRepository,
        CandidatesService,
        CoverageService,
        RunScorer,
        RunCellsRepository,
        AnalysisService,
        GuestWorkspaceService,
        EntitlementService,
        NotificationsService])
], RunWorker);
export { RunWorker };
//# sourceMappingURL=run-worker.service.js.map