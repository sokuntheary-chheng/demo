import { areaSelection } from '@where2open/contracts';
import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DEFAULT_CELL_M, MIN_SITE_SPACING_M, TOP_SITES, type DraftInputs, type RunStage, type RunSummary } from '@where2open/contracts';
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
import type { Prisma } from '../generated/prisma/client.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { DatasetRepository } from '../spatial/dataset.repository.js';
import { DATASET } from '../spatial/datasets.js';
import { factorLists, perTenThousand } from './existing.js';
import { RunCellsRepository } from './run-cells.repository.js';
import { RunScorer } from './run-scorer.js';
import { typeForRun } from './run-type.js';
import { USAGE } from './usage.js';

/** A failure with a code the UI can translate. The message never carries internal details. */
export class RunFailure extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

/** The user asked to stop. */
class RunCancelled extends Error {}

/** The run was taken over by the reaper or finished elsewhere; this worker just stops without touching it. */
class RunAborted extends Error {}

const PROGRESS: Record<RunStage, [number, number]> = {
  grid: [2, 8],
  evidence: [8, 68],
  score: [68, 78],
  rank: [78, 84],
  details: [84, 98],
};

type RunRow = Prisma.AnalysisRunGetPayload<{ include: { business: { include: { category: true } } } }>;

/**
 * Runs the queue of analysis runs. The queue is the analysis_runs table: a worker claims one queued row with
 * FOR UPDATE SKIP LOCKED, so several workers (or API instances) never take the same run. A reaper puts runs whose
 * heartbeat stopped back in the queue once, then fails them. Quota is reserved when the run is queued, committed
 * when it finishes and released on failure, cancel or stall (D-35, D-43).
 */
@Injectable()
export class RunWorker implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(RunWorker.name);
  private timers: NodeJS.Timeout[] = [];
  private active = 0;
  private paused = false;
  private readonly concurrency: number;
  private readonly stallMs: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly types: BusinessTypesService,
    private readonly datasets: DatasetRepository,
    private readonly candidates: CandidatesService,
    private readonly coverage: CoverageService,
    private readonly scorer: RunScorer,
    private readonly cellAreas: RunCellsRepository,
    private readonly analysis: AnalysisService,
    private readonly workspace: GuestWorkspaceService,
    private readonly entitlements: EntitlementService,
    private readonly notifications: NotificationsService,
  ) {
    this.concurrency = positiveInt(config.get<string>('RUN_WORKER_CONCURRENCY'), 1);
    this.stallMs = positiveInt(config.get<string>('RUN_STALL_SECONDS'), 120) * 1000;
  }

  onApplicationBootstrap() {
    if (this.config.get<string>('RUN_WORKER_ENABLED') === 'false') return;
    const poll = positiveInt(this.config.get<string>('RUN_POLL_MS'), 2000);
    this.timers.push(
      setInterval(() => this.guard(() => this.tick()), poll),
      setInterval(() => this.guard(() => this.reap()), 30_000),
    );
    this.logger.log(`Run worker started (concurrency ${this.concurrency})`);
  }

  /** A failing timer job (the database is down or asleep) must never end the process: log once, keep polling, log when it recovers. */
  private guard(job: () => Promise<unknown>): void {
    job().then(
      () => {
        if (!this.paused) return;
        this.paused = false;
        this.logger.log('Run worker resumed: the database answers again');
      },
      (error: unknown) => {
        if (this.paused) return;
        this.paused = true;
        this.logger.warn(`Run worker paused, it retries on the next poll: ${error instanceof Error ? error.message : String(error)}`);
      },
    );
  }

  onModuleDestroy() {
    for (const t of this.timers) clearInterval(t);
  }

  /** Claims and runs queued runs until the concurrency limit is reached or the queue is empty. */
  async tick(): Promise<number> {
    let processed = 0;
    while (this.active < this.concurrency) {
      const id = await this.claim();
      if (!id) break;
      this.active++;
      processed++;
      void this.execute(id)
        .catch((error: unknown) => this.logger.error(`Run ${id} stopped: ${error instanceof Error ? error.message : String(error)}`))
        .finally(() => this.active--);
    }
    return processed;
  }

  /** Runs one claimed run to the end. Used by tests so they can await the result. */
  async runNext(): Promise<string | null> {
    const id = await this.claim();
    if (id) await this.execute(id);
    return id;
  }

  private async claim(): Promise<string | null> {
    const rows = await this.prisma.$queryRaw<{ id: string }[]>`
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

  /** Requeues a run whose worker went quiet (once), fails it the second time, and cancels queued runs the user cancelled. */
  async reap(now = new Date()): Promise<void> {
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
      } else {
        await this.finishFailed(run.id, 'stalled');
      }
    }
  }

  private async execute(id: string): Promise<void> {
    const run = await this.prisma.analysisRun.findUnique({ where: { id }, include: { business: { include: { category: true } } } });
    if (!run) return;
    try {
      await this.process(run);
    } catch (error) {
      if (error instanceof RunAborted) {
        this.logger.warn(`Run ${run.id} was taken over; this worker stopped`);
      } else if (error instanceof RunCancelled) {
        await this.finishCancelled(run.id);
      } else if (error instanceof RunFailure) {
        await this.finishFailed(run.id, error.code);
      } else {
        this.logger.error(`Run ${run.id} failed`, error instanceof Error ? error.stack : String(error));
        await this.finishFailed(run.id, 'internal_error');
      }
    }
  }

  private async progress(runId: string, stage: RunStage, percent: number): Promise<void> {
    const row = await this.prisma.analysisRun.findUnique({ where: { id: runId }, select: { cancelRequested: true, status: true } });
    if (!row || row.status !== 'running') throw new RunAborted();
    if (row.cancelRequested) throw new RunCancelled();
    await this.prisma.analysisRun.updateMany({
      where: { id: runId, status: 'running' },
      data: { stage, progress: Math.round(percent), heartbeatAt: new Date() },
    });
  }

  private async process(run: RunRow): Promise<void> {
    const inputs = run.inputs as DraftInputs;
    const radiusM = inputs.preferences?.radiusM ?? DEFAULT_RADIUS_M;
    const selection = areaSelection(inputs.area);
    const area = { districtIds: selection.districtIds, sangkatPcodes: selection.sangkatPcodes };
    const evaluate = run.kind === 'evaluate';
    const existingAt = inputs.existingLocation;
    if (evaluate && !existingAt) throw new RunFailure('no_location');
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
    if (cells.length === 0) throw new RunFailure('no_candidates');
    await this.progress(run.id, 'grid', to);

    const [evFrom, evTo] = PROGRESS.evidence;
    const scored = await this.scorer.scoreCells(cells, type, radiusM, current, {
      onChunk: (done, total) => this.progress(run.id, 'evidence', evFrom + ((evTo - evFrom) * done) / total),
    });

    await this.progress(run.id, 'score', PROGRESS.score[1]);
    const ranked = scored.filter((c) => c.score !== null);
    if (ranked.length === 0) throw new RunFailure('no_scores');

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
    const top = selectSpaced(
      pool.map((c) => ({ lng: c.lng, lat: c.lat, score: c.score as number, index: c.index })),
      TOP_SITES,
      MIN_SITE_SPACING_M,
    );
    await this.progress(run.id, 'rank', PROGRESS.rank[1]);

    const searchId = await this.ensureSearch(run, selection.districtIds.length === 1 ? selection.districtIds[0] : undefined, radiusM);
    await this.workspace.deleteRunOutputs(run.id, run.discoverySearchId);
    const [dFrom, dTo] = PROGRESS.details;
    let best: number | null = null;
    const topScores: number[] = [];
    let existing: RunSummary['existing'];
    if (evaluate && existingAt) {
      await this.progress(run.id, 'details', dFrom);
      const mine = await this.analysis.computeAt(existingAt, radiusM, type, current, khans.id, 'Your location');
      await this.workspace.saveForRun(
        {
          result: mine.result,
          type,
          evidence: mine.evidence,
          datasetVersionIds: mine.used.map((d) => ({ id: d.id, usage: USAGE[d.name] ?? d.name })),
          request: { runId: run.id, rank: 0, ...existingAt, radiusM, businessTypeId: type.id },
        },
        { runId: run.id, searchId, rank: 0 },
      );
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
      await this.workspace.saveForRun(
        {
          result: computed.result,
          type,
          evidence: computed.evidence,
          datasetVersionIds: computed.used.map((d) => ({ id: d.id, usage: USAGE[d.name] ?? d.name })),
          request: { runId: run.id, rank: i + 1, cellIndex: site.index, lng: site.lng, lat: site.lat, radiusM, businessTypeId: type.id },
        },
        { runId: run.id, searchId, rank: i + 1 },
      );
      if (computed.result.total !== null) topScores.push(computed.result.total);
      if (computed.result.total !== null && (best === null || computed.result.total > best)) best = computed.result.total;
    }

    if (existing) {
      const scores = [...topScores];
      existing.betterAlternatives = scores.filter((s) => existing!.score !== null && s > existing!.score).length;
      existing.bestAlternativeScore = scores.length ? Math.max(...scores) : null;
      best = existing.score;
    }

    const summary: RunSummary = {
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

  private async ensureSearch(run: RunRow, districtId: string | undefined, radiusM: number): Promise<string> {
    const project =
      (await this.prisma.researchProject.findFirst({
        where: { userId: run.userId, businessProfileId: run.businessProfileId, deletedAt: null },
        select: { id: true },
      })) ??
      (await this.prisma.researchProject.create({
        data: { userId: run.userId, businessProfileId: run.businessProfileId, name: run.business.name },
        select: { id: true },
      }));
    if (run.discoverySearchId) return run.discoverySearchId;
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

  private async finishDone(run: RunRow, best: number | null, summary: RunSummary): Promise<void> {
    const moved = await this.prisma.analysisRun.updateMany({
      where: { id: run.id, status: 'running', cancelRequested: false },
      data: { status: 'done', stage: null, progress: 100, bestScore: best, summary: summary as unknown as Prisma.InputJsonValue, completedAt: new Date(), errorMessage: null },
    });
    if (moved.count !== 1) {
      const now = await this.prisma.analysisRun.findUnique({ where: { id: run.id }, select: { cancelRequested: true } });
      throw now?.cancelRequested ? new RunCancelled() : new RunAborted();
    }
    if (run.usageRecordId) await this.entitlements.commit(run.usageRecordId);
    await this.notifications.create(run.userId, 'run_done', { name: run.name, bestScore: best }, { runId: run.id });
    await this.quotaNotices(run.userId);
  }

  private async finishFailed(runId: string, code: string): Promise<void> {
    const run = await this.prisma.analysisRun.findUnique({ where: { id: runId }, select: { userId: true, name: true, usageRecordId: true, status: true } });
    if (!run || run.status === 'done') return;
    const moved = await this.prisma.analysisRun.updateMany({
      where: { id: runId, status: { in: ['running', 'queued'] } },
      data: { status: 'failed', stage: null, errorMessage: code, completedAt: new Date() },
    });
    if (moved.count === 1) await this.discardOutputs(runId);
    if (run.usageRecordId) await this.entitlements.release(run.usageRecordId);
    await this.notifications.create(run.userId, 'run_failed', { name: run.name, code }, { runId });
  }

  private async finishCancelled(runId: string): Promise<void> {
    const run = await this.prisma.analysisRun.findUnique({ where: { id: runId }, select: { userId: true, name: true, usageRecordId: true } });
    if (!run) return;
    const moved = await this.prisma.analysisRun.updateMany({
      where: { id: runId, status: { in: ['running', 'queued'] } },
      data: { status: 'cancelled', stage: null, completedAt: new Date() },
    });
    if (moved.count === 1) await this.discardOutputs(runId);
    if (run.usageRecordId) await this.entitlements.release(run.usageRecordId);
    await this.notifications.create(run.userId, 'run_cancelled', { name: run.name }, { runId });
  }

  /** A run that did not finish returns its quota unit, so it keeps no scored cells or site analyses either. */
  private async discardOutputs(runId: string): Promise<void> {
    const run = await this.prisma.analysisRun.findUnique({ where: { id: runId }, select: { discoverySearchId: true } });
    await this.prisma.runCell.deleteMany({ where: { runId } });
    await this.workspace.deleteRunOutputs(runId, run?.discoverySearchId ?? null);
  }

  /** One notice each at 70%, 90% and 100% of the monthly quota, each only once per usage period. */
  private async quotaNotices(userId: string): Promise<void> {
    const entitlement = await this.entitlements.entitlementFor(userId);
    const quota = entitlement.plan.monthlyAnalysisQuota;
    if (quota === null) return;
    const usage = await this.entitlements.usage(userId, quota);
    const period = usage.periodStart;
    const type = usage.state === 'exhausted' ? 'quota_100' : usage.state === 'critical' ? 'quota_90' : usage.state === 'high' ? 'quota_70' : null;
    if (type) await this.notifications.create(userId, type, { used: usage.used, quota }, { dedupeKey: `${type}:${period}` });
  }
}
