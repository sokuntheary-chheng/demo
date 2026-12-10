import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { scorePoint, type FactorKey } from '@where2open/scoring';
import { ApiError } from '../common/api-error.js';
import { parseOrThrow } from '../common/zod.js';
import { BusinessTypesService } from '../catalog/business-types.service.js';
import { AreaRepository, type Bounds } from '../spatial/area.repository.js';
import { DatasetRepository } from '../spatial/dataset.repository.js';
import { DATASET, type DatasetInfo } from '../spatial/datasets.js';
import { analysisIdSchema, createAnalysisSchema } from './analysis.schemas.js';
import type { AnalysisResult, FactorView, ProvenanceEntry } from './analysis.types.js';
import { CityReferenceService } from './city-reference.service.js';
import { EvidenceService } from './evidence.service.js';
import { GuestWorkspaceService } from './guest-workspace.service.js';
import { buildWarnings } from './warnings.js';

const RADII = [500, 1000, 2000];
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

  /** Pre-computes the city reference percentiles so the first request is as fast as the rest. */
  async warmUp(): Promise<void> {
    const started = Date.now();
    const current = await this.datasets.current();
    const places = current.get(DATASET.places);
    const pop = current.get(DATASET.population);
    if (!places || !pop) return;
    const probe = { lng: 104.9255, lat: 11.5528 };
    for (const item of await this.types.listActive()) {
      for (const radiusM of RADII) await this.evidence.collect(probe, radiusM, item, current);
    }
    this.logger.log(`City references ready in ${Date.now() - started} ms`);
  }

  async create(body: unknown): Promise<AnalysisResult> {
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

    const [khan, collected] = await Promise.all([
      this.areas.khanAt(khans.id, at),
      this.evidence.collect(at, req.radiusM, type, current),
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

    await this.workspace.save({
      result,
      type,
      evidence: collected.input,
      datasetVersionIds: used.map((d) => ({ id: d.id, usage: USAGE[d.name] ?? d.name })),
      request: { lng: req.lng, lat: req.lat, radiusM: req.radiusM, businessTypeId: req.businessTypeId },
    });
    return result;
  }

  async get(id: string): Promise<AnalysisResult> {
    const parsed = parseOrThrow(analysisIdSchema, id);
    const found = await this.workspace.find(parsed);
    if (!found) throw new ApiError(404, 'analysis_not_found', 'No analysis with that id.');
    return found;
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

