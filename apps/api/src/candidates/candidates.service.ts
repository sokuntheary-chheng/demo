import { Injectable } from '@nestjs/common';
import { areaSelection, type AreaSelection, type CandidateSummary } from '@where2open/contracts';
import { ApiError } from '../common/api-error.js';
import { checkSelection } from '../coverage/area-selection.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { DATASET } from '../spatial/datasets.js';
import { DatasetRepository } from '../spatial/dataset.repository.js';
import { CandidatesRepository, type GridOptions } from './candidates.repository.js';

/** Only major roads are mapped in the dataset, so "has road access" means a major road within this distance. */
export const ACCESS_M = 300;
const CACHE_MS = 10 * 60_000;
const CACHE_MAX = 200;

interface CandidateQuery {
  districtId?: string;
  districtIds?: string[];
  sangkatPcodes?: string[];
  cellM: number;
}

@Injectable()
export class CandidatesService {
  private readonly cache = new Map<string, { at: number; value: CandidateSummary }>();

  constructor(
    private readonly repo: CandidatesRepository,
    private readonly datasets: DatasetRepository,
    private readonly prisma: PrismaService,
  ) {}

  private async options(cellM: number, selection: AreaSelection): Promise<GridOptions> {
    const current = await this.datasets.current();
    const roads = current.get(DATASET.roads);
    if (!roads) throw new ApiError(503, 'roads_missing', 'The road dataset is not loaded.');
    return { cellM, accessM: ACCESS_M, roadsVersion: roads.id, waterVersion: current.get(DATASET.water)?.id ?? null, selection };
  }

  async preview(query: CandidateQuery, now = Date.now()): Promise<CandidateSummary> {
    const selection = areaSelection(query);
    const key = `${[...selection.districtIds].sort().join(',') || 'city'}|${[...selection.sangkatPcodes].sort().join(',')}:${query.cellM}`;
    const hit = this.cache.get(key);
    if (hit && now - hit.at < CACHE_MS) return hit.value;

    await checkSelection(this.prisma, selection);
    const options = await this.options(query.cellM, selection);
    const counts = await this.repo.counts(options);
    if (counts.total === 0) throw new ApiError(404, 'area_not_found', 'This district was not found.');
    const value: CandidateSummary = {
      cellM: query.cellM,
      accessM: ACCESS_M,
      ...counts,
      waterChecked: options.waterVersion !== null,
    };
    if (this.cache.size >= CACHE_MAX) this.cache.delete(this.cache.keys().next().value as string);
    this.cache.set(key, { at: now, value });
    return value;
  }

  /** The surviving cell centres, for the analysis run (R-05). */
  async cells(query: CandidateQuery) {
    return this.repo.cells(await this.options(query.cellM, areaSelection(query)));
  }
}
