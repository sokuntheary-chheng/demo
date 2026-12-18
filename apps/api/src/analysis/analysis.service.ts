import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { scorePoint, SUPPORTED_RADII_M, type FactorKey, type ScoringInput } from '@where2open/scoring';
import { ApiError } from '../common/api-error.js';
import { parseOrThrow } from '../common/zod.js';
import { BusinessTypesService, type ResolvedBusinessType } from '../catalog/business-types.service.js';
import { AreaRepository, type Bounds } from '../spatial/area.repository.js';
import { DatasetRepository } from '../spatial/dataset.repository.js';
import { DATASET, type DatasetInfo, type Point } from '../spatial/datasets.js';
import type { CatchmentView } from '@where2open/contracts';
import { perTenThousand } from '../runs/existing.js';
import { analysisIdSchema, createAnalysisSchema } from './analysis.schemas.js';
import type { AnalysisResult, FactorView, ProvenanceEntry } from './analysis.types.js';
import { CityReferenceService } from './city-reference.service.js';
import { EvidenceService } from './evidence.service.js';
import { GuestWorkspaceService } from './guest-workspace.service.js';
import { buildWarnings } from './warnings.js';

const USAGE: Record<string, string> = {
  [DATASET.places]: 'Competitors, customer-magnet places, facilities and bus stops',
  [DATASET.population]: 'Residents within the radius (area-weighted) and city reference sample',
  [DATASET.roads]: 'Nearest major road and road length within the radius',
  [DATASET.khans]: 'Service-area bounds and khan lookup',
};

@Injectable()
export class AnalysisService implements OnApplicationBootstrap {
  private readonly logger = new Logger(AnalysisService.name);
  private readonly boundsCache = new Map<string, Bounds | null>();

  constructor(
    private readonly types: BusinessTypesService,
    private readonly datasets: DatasetRepository,
    private readonly areas: AreaRepository,
    private readonly evidence: EvidenceService,
    private readonly references: CityReferenceService,
    private readonly workspace: GuestWorkspaceService,
    private readonly config: ConfigService,
  ) {}

  onApplicationBootstrap() {
    if (this.config.get<string>('WARMUP') === 'false') return;
    this.warmUp().catch((error: unknown) => this.logger.warn(`Warm-up failed: ${String(error)}`));
  }

  /**
   * Computes (or loads) and stores the city reference percentiles for every supported radius and active business
   * type, so the first request at any radius is as fast as the rest. Safe to run again: stored references are reused.
   */
  async warmUp(): Promise<void> {
    const started = Date.now();
    const current = await this.datasets.current();
    const places = current.get(DATASET.places);
    const pop = current.get(DATASET.population);
    if (!places || !pop) return;
    const probe = { lng: 104.9255, lat: 11.5528 };
    for (const item of await this.types.listActive()) {
      for (const radiusM of SUPPORTED_RADII_M) {
        const radiusStarted = Date.now();
        await this.evidence.collect(probe, radiusM, item, current);
        this.logger.log(`References for ${item.id} at ${radiusM} m ready in ${Date.now() - radiusStarted} ms`);
      }
    }
    this.logger.log(`City references ready in ${Date.now() - started} ms`);
  }

  /** `options.label` is for internal callers (the demo seed). The HTTP schema does not accept it. */
  async create(body: unknown, options: { label?: string } = {}): Promise<AnalysisResult> {
    const req = parseOrThrow(createAnalysisSchema, body);
    if (req.weights !== undefined && req.weights !== null) {
      throw new ApiError(403, 'custom_weights_require_account', 'Custom weights need an account. Guests use the preset weights.');
    }

    const type = await this.types.resolve(req.businessTypeId);
    const current = await this.datasets.current();
    const khans = current.get(DATASET.khans);
    if (!khans) throw new ApiError(503, 'dataset_unavailable', 'The khan boundary dataset is not loaded.');

    const at = { lng: req.lng, lat: req.lat };
    const bounds = await this.bounds(khans.id);
    if (!bounds || at.lng < bounds.west || at.lng > bounds.east || at.lat < bounds.south || at.lat > bounds.north) {
      throw new ApiError(422, 'outside_service_area', 'That point is outside the mapped Phnom Penh area.');
    }

    const { result, evidence, used } = await this.computeAt(at, req.radiusM, type, current, khans.id, options.label ?? null);

    await this.workspace.save({
      result,
      type,
      evidence,
      datasetVersionIds: used.map((d) => ({ id: d.id, usage: USAGE[d.name] ?? d.name })),
      request: { lng: req.lng, lat: req.lat, radiusM: req.radiusM, businessTypeId: req.businessTypeId },
    });
    return result;
  }

  /** Scores one point and builds the full result. Shared by the single-point route and the analysis runs. */
  async computeAt(
    at: Point,
    radiusM: number,
    type: ResolvedBusinessType,
    current: Map<string, DatasetInfo>,
    khansId: string,
    label: string | null,
  ): Promise<{ result: AnalysisResult; evidence: ScoringInput; used: DatasetInfo[] }> {
    const [khan, collected] = await Promise.all([
      this.areas.khanAt(khansId, at),
      this.evidence.collect(at, radiusM, type, current),
    ]);

    const scored = scorePoint(collected.input, type.weights);
    const used = [DATASET.places, DATASET.population, DATASET.roads, DATASET.khans]
      .map((name) => current.get(name))
      .filter((d): d is DatasetInfo => d !== undefined);

    const factors = {} as Record<FactorKey, FactorView>;
    for (const f of scored.factors) {
      factors[f.key] = {
        score: f.value,
        status: f.status === 'real' ? 'ok' : 'missing',
        weight: f.weight,
        effectiveWeight: f.effectiveWeight,
        raw: f.raw,
        flags: f.flags,
        missingReason: f.missingReason,
      };
    }

    const result: AnalysisResult = {
      id: randomUUID(),
      label,
      class: 'calculated',
      modelVersion: scored.modelVersion,
      createdAt: new Date().toISOString(),
      location: at,
      radiusM: scored.radius,
      khan: khan ? { code: khan.code, name: khan.name } : null,
      businessType: { id: type.id, name: type.name, isTuned: type.isTuned },
      total: scored.score,
      coverage: scored.coverage,
      confidence: scored.confidence,
      confidenceReason: scored.confidenceReason,
      factors,
      weights: type.weights,
      missingFactors: scored.missingFactors,
      context: {
        competitors: collected.context.competitors.map(roundDistance),
        customerMagnets: collected.context.customerMagnets.map(roundDistance),
      },
      warnings: buildWarnings(scored),
      provenance: used.map(toProvenance),
    };

    return { result, evidence: collected.input, used };
  }

  async get(id: string, userId?: string): Promise<AnalysisResult> {
    const parsed = parseOrThrow(analysisIdSchema, id);
    const found = (await this.workspace.find(parsed)) ?? (userId ? await this.workspace.findForUser(parsed, userId) : null);
    if (!found) throw new ApiError(404, 'analysis_not_found', 'No analysis with that id.');
    return found;
  }

  /** The same place seen at 500 m and 1 km, for the details page. Only for an analysis that belongs to the user's run. */
  async catchments(id: string, userId: string): Promise<CatchmentView[]> {
    const parsed = parseOrThrow(analysisIdSchema, id);
    const result = await this.workspace.findForUser(parsed, userId);
    if (!result) throw new ApiError(404, 'analysis_not_found', 'No analysis with that id.');
    const type = await this.types.resolve(result.businessType.id);
    const current = await this.datasets.current();
    return Promise.all(
      [500, 1000].map(async (radiusM) => {
        const { input } = await this.evidence.collect(result.location, radiusM, type, current);
        const competitors = input.competition.configured ? input.competition.count : null;
        return {
          radiusM,
          residents: input.population === null ? null : Math.round(input.population),
          competitors,
          competitorsPer10k: perTenThousand(competitors, input.population),
          magnets: input.target.configured ? input.target.count : null,
          facilities: input.facilities.count,
          busStops: input.accessibility.busCount,
          roadKm: input.accessibility.roadLengthM === null ? null : Math.round(input.accessibility.roadLengthM / 100) / 10,
        };
      }),
    );
  }

  private async bounds(khanVersionId: string): Promise<Bounds | null> {
    if (!this.boundsCache.has(khanVersionId)) this.boundsCache.set(khanVersionId, await this.areas.bounds(khanVersionId));
    return this.boundsCache.get(khanVersionId) ?? null;
  }
}

function roundDistance<T extends { distanceM: number }>(p: T): T {
  return { ...p, distanceM: Math.round(p.distanceM) };
}

function toProvenance(d: DatasetInfo): ProvenanceEntry {
  return {
    dataset: d.name,
    source: d.sourceName,
    version: d.versionLabel,
    licence: d.licenseName,
    retrievedAt: d.retrievedAt.toISOString().slice(0, 10),
    mode: d.dataMode,
    class: 'open',
    limitations: d.limitations,
  };
}

