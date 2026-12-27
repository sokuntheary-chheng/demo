import { Injectable } from '@nestjs/common';
import { MAX_EXTRA_DETAILS, type DraftInputs, type RunSummary } from '@where2open/contracts';
import { DEFAULT_RADIUS_M } from '@where2open/scoring';
import { AnalysisService } from '../analysis/analysis.service.js';
import { GuestWorkspaceService } from '../analysis/guest-workspace.service.js';
import { BusinessTypesService } from '../catalog/business-types.service.js';
import { ApiError } from '../common/api-error.js';
import { KeyedLock } from '../common/gate.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { DatasetRepository } from '../spatial/dataset.repository.js';
import { DATASET } from '../spatial/datasets.js';
import { typeForRun } from './run-type.js';
import { USAGE } from './usage.js';

const SAME_PLACE_DEGREES = 1e-6;

interface Snapshot {
  request?: { cellIndex?: number; lng?: number; lat?: number };
}

/**
 * The top ten sites of a run have full analyses. When the user moves the weight sliders another cell can reach the
 * top; this builds the same full analysis for that cell on request, a few per run, and reuses it afterwards.
 */
@Injectable()
export class RunDetailsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly types: BusinessTypesService,
    private readonly datasets: DatasetRepository,
    private readonly analysis: AnalysisService,
    private readonly workspace: GuestWorkspaceService,
  ) {}

  private readonly opening = new KeyedLock();

  ensure(userId: string, runId: string, cellIndex: number): Promise<{ analysisId: string }> {
    return this.opening.run(runId, () => this.build(userId, runId, cellIndex));
  }

  private async build(userId: string, runId: string, cellIndex: number): Promise<{ analysisId: string }> {
    const run = await this.prisma.analysisRun.findFirst({
      where: { id: runId, userId, deletedAt: null },
      include: { business: { include: { category: { select: { slug: true } } } } },
    });
    if (!run) throw new ApiError(404, 'run_not_found', 'Analysis not found.');
    if (run.status !== 'done' || !run.discoverySearchId) throw new ApiError(409, 'run_not_ready', 'This analysis has no results yet.');
    const cell = await this.prisma.runCell.findUnique({ where: { runId_cellIndex: { runId, cellIndex } } });
    if (!cell) throw new ApiError(404, 'cell_not_found', 'That site is not part of this analysis.');

    const stored = await this.prisma.locationAnalysis.findMany({
      where: { analysisRunId: runId },
      select: { id: true, rank: true, inputSnapshot: true },
    });
    const same = stored.find((a) => {
      const request = (a.inputSnapshot as Snapshot | null)?.request;
      if (request?.cellIndex === cellIndex) return true;
      return (
        request?.lng !== undefined &&
        request.lat !== undefined &&
        Math.abs(request.lng - cell.lng) < SAME_PLACE_DEGREES &&
        Math.abs(request.lat - cell.lat) < SAME_PLACE_DEGREES
      );
    });
    if (same) return { analysisId: same.id };

    const extras = stored.filter((a) => (a.rank ?? 0) >= 100).length;
    if (extras >= MAX_EXTRA_DETAILS) {
      throw new ApiError(409, 'details_limit', `You can open details for ${MAX_EXTRA_DETAILS} extra sites per analysis.`);
    }

    const summary = run.summary as RunSummary;
    const inputs = run.inputs as DraftInputs;
    const radiusM = summary.radiusM ?? inputs.preferences?.radiusM ?? DEFAULT_RADIUS_M;
    const type = typeForRun(await this.types.resolve(run.business.category.slug), inputs);
    const current = await this.datasets.current();
    const khans = current.get(DATASET.khans);
    if (!khans) throw new ApiError(503, 'dataset_unavailable', 'The district boundaries are not loaded.');

    const computed = await this.analysis.computeAt({ lng: cell.lng, lat: cell.lat }, radiusM, type, current, khans.id, `Site ${cellIndex}`);
    const rank = 100 + extras;
    await this.workspace.saveForRun(
      {
        result: computed.result,
        type,
        evidence: computed.evidence,
        datasetVersionIds: computed.used.map((d) => ({ id: d.id, usage: USAGE[d.name] ?? d.name })),
        request: { runId, rank, cellIndex, lng: cell.lng, lat: cell.lat, radiusM, businessTypeId: type.id },
      },
      { runId, searchId: run.discoverySearchId, rank },
    );
    return { analysisId: computed.result.id };
  }
}
