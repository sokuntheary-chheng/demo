import { Injectable } from '@nestjs/common';
import type { AreaRecommendation, AreaSignalView, SiteAreaView } from '@where2open/contracts';
import type { ProvenanceEntry } from '../analysis/analysis.types.js';
import { BusinessTypesService } from '../catalog/business-types.service.js';
import { ApiError } from '../common/api-error.js';
import { DatasetRepository } from '../spatial/dataset.repository.js';
import { DATASET, type DatasetInfo, type Point } from '../spatial/datasets.js';
import { cityRate, opportunitySignal, per10k, sortAreas, type OpportunitySignal, type SortOrder } from './area-metrics.js';
import { AreasRepository, type SangkatRow, type VersionIds } from './areas.repository.js';
import { recommend } from './recommendations.js';

export type AreaSort = 'name' | 'population' | 'density' | 'places' | 'placesPer10k' | 'roadKm' | 'gap';

export interface AreaQuery {
  khan?: string;
  coverage?: string[];
  sort: AreaSort;
  order?: SortOrder;
  businessType?: string;
  subcategories?: string[];
}

export const SANGKAT_ATTRIBUTION =
  'Sangkat boundaries: OCHA COD-AB Cambodia (CC BY-IGO), via the Humanitarian Data Exchange; boundary vintage is not stated in the file. ' +
  'Adapted: population added from WorldPop 2020 (CC BY 4.0, a model estimate) and merged with OpenStreetMap place counts.';
const KHAN_SOURCE = 'OCHA COD-AB Cambodia (the sangkat boundary file)';
const KHAN_NOTE =
  'Analyses use the OpenStreetMap khan outline. The two outlines differ slightly, so a place near a border can fall in a different khan in each.';
const CLASSES = { boundaries: 'open', population: 'calculated', placeCounts: 'calculated', roadKm: 'calculated' } as const;
const NOTES = [
  'Population is a model estimate (WorldPop 2020 cells weighted by the share of each cell inside the area), not a census count.',
  'Place counts are places mapped in OpenStreetMap. A mapped place is not proof that it is open, and a low count can mean the area is poorly mapped (see data coverage).',
  'Road length is the length of major roads (trunk to tertiary) inside the boundary.',
];

const round = (x: number | null, digits: number): number | null => (x === null ? null : Math.round(x * 10 ** digits) / 10 ** digits);

interface Reference {
  population: number;
  places: number;
  placesPer10k: number;
  category?: { subcategories: string[]; places: number; per10k: number };
}

interface Context {
  versions: VersionIds;
  datasets: Map<string, DatasetInfo>;
  subcategories: string[] | null;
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

function dominantCoverage(rows: Array<{ population: number; dataCoverage: string }>): string {
  const byClass = new Map<string, number>();
  for (const r of rows) byClass.set(r.dataCoverage, (byClass.get(r.dataCoverage) ?? 0) + r.population);
  return [...byClass.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'Low';
}

@Injectable()
export class AreasService {
  constructor(
    private readonly repo: AreasRepository,
    private readonly datasets: DatasetRepository,
    private readonly types: BusinessTypesService,
  ) {}

  async listSangkats(query: AreaQuery) {
    const { ctx, rows, reference } = await this.load(query);
    const withSignal = (r: SangkatRow) => (ctx.subcategories ? { signal: this.signal(r, reference) } : {});
    let items = rows.map((r) => ({ ...this.base(r), ...withSignal(r) }));
    if (query.khan) items = items.filter((i) => i.khanCode === query.khan);
    if (query.coverage?.length) items = items.filter((i) => query.coverage!.includes(i.dataCoverage));
    const sorted = this.sort(items, query);
    return { items: sorted, meta: this.meta(ctx, reference, query, sorted.length) };
  }

  async sangkat(pcode: string, query: Pick<AreaQuery, 'businessType' | 'subcategories'>) {
    const { ctx, rows, reference } = await this.load(query);
    const row = rows.find((r) => r.pcode === pcode);
    if (!row) throw new ApiError(404, 'sangkat_not_found', `No sangkat has the code "${pcode}".`);
    const [counts, roadTypes] = await Promise.all([this.repo.categoryCounts(ctx.versions.places, pcode), this.repo.roadKmByType(ctx.versions, pcode)]);
    const base = this.base(row);
    const limitations = [
      'The population shown is a model estimate (WorldPop 2020), not a census count.',
      'Mapped places are not a census of businesses: they say nothing about sales, rent, foot traffic or whether a place is still open.',
    ];
    if (row.dataCoverage === 'Low') limitations.push('OpenStreetMap coverage is Low in this sangkat, so the counts are likely incomplete.');
    return {
      sangkat: { ...base, khan: { code: row.khanCode, name: row.khanName, source: KHAN_SOURCE, note: KHAN_NOTE } },
      categories: counts.map((c) => ({ category: c.category, subcategory: c.subcategory, count: c.count, per10k: round(per10k(c.count, row.population), 2) })),
      roads: { km: round(row.roadKm, 2), byType: roadTypes.map((t) => ({ type: t.type, km: round(t.km, 2) })) },
      ...(ctx.subcategories ? { signal: this.signal(row, reference) } : {}),
      ...(query.businessType ? { recommendation: await this.recommendation(query.businessType, row, ctx.subcategories ? this.signal(row, reference) : null) } : {}),
      limitations,
      meta: this.meta(ctx, reference, query, 1),
    };
  }

  private async recommendation(typeId: string, row: SangkatRow, signal: AreaSignalView | null): Promise<AreaRecommendation> {
    const type = await this.types.resolve(typeId);
    return recommend({
      type: { id: type.id, name: type.name, isTuned: type.isTuned },
      signal,
      coverage: row.dataCoverage as 'High' | 'Medium' | 'Low',
      population: row.population,
      places: row.places,
      roadKm: round(row.roadKm, 2),
    });
  }

  /** The sangkat a point lies in, with its measures and the signal for one business type. Null outside every sangkat. */
  async atPoint(at: Point, businessTypeId: string, businessTypeName: string): Promise<SiteAreaView | null> {
    const { ctx, rows, reference } = await this.load({ businessType: businessTypeId });
    const pcode = await this.repo.sangkatAt(ctx.versions.sangkats, at);
    const row = pcode ? rows.find((r) => r.pcode === pcode) : undefined;
    if (!row) return null;
    const base = this.base(row);
    const meta = this.meta(ctx, reference, { businessType: businessTypeId }, 1);
    const hasSignal = ctx.subcategories !== null;
    return {
      pcode: base.pcode,
      name: base.name,
      nameKm: base.nameKm,
      population: base.population,
      densityPerKm2: base.densityPerKm2,
      places: base.places,
      placesPer10k: base.placesPer10k,
      roadKm: base.roadKm,
      dataCoverage: row.dataCoverage as SiteAreaView['dataCoverage'],
      khan: { code: row.khanCode, name: row.khanName, source: KHAN_SOURCE, note: KHAN_NOTE },
      signal: hasSignal ? this.signal(row, reference) : null,
      signalFor: hasSignal ? businessTypeName : null,
      recommendation: await this.recommendation(businessTypeId, row, hasSignal ? this.signal(row, reference) : null),
      notes: meta.notes,
      attribution: SANGKAT_ATTRIBUTION,
      provenance: meta.provenance.map((p) => ({
        dataset: p.dataset,
        source: p.source,
        version: p.version,
        licence: p.licence,
        retrievedAt: p.retrievedAt,
        limitations: p.limitations,
      })),
    };
  }

  async listKhans(query: AreaQuery) {
    const { ctx, rows, reference } = await this.load(query);
    const groups = new Map<string, SangkatRow[]>();
    for (const r of rows) groups.set(r.khanCode, [...(groups.get(r.khanCode) ?? []), r]);
    const items = [...groups.entries()].map(([khanCode, group]) => {
      const population = group.reduce((a, r) => a + r.population, 0);
      const areaKm2 = group.reduce((a, r) => a + r.areaKm2, 0);
      const places = group.reduce((a, r) => a + r.places, 0);
      const categoryPlaces = group.reduce((a, r) => a + r.categoryPlaces, 0);
      const roadKm = group.reduce((a, r) => a + r.roadKm, 0);
      const coverage = { High: 0, Medium: 0, Low: 0 } as Record<string, number>;
      for (const r of group) coverage[r.dataCoverage] = (coverage[r.dataCoverage] ?? 0) + 1;
      const dataCoverage = dominantCoverage(group);
      return {
        khanCode,
        name: group[0].khanName ?? khanCode,
        sangkatCount: group.length,
        population,
        areaKm2: round(areaKm2, 2),
        densityPerKm2: areaKm2 > 0 ? round(population / areaKm2, 1) : null,
        places,
        placesPer10k: round(per10k(places, population), 2),
        roadKm: round(roadKm, 2),
        coverage,
        dataCoverage,
        ...(ctx.subcategories
          ? { signal: this.present(opportunitySignal({ places: categoryPlaces, population, coverage: dataCoverage, cityPer10k: reference.category!.per10k })) }
          : {}),
      };
    });
    const sorted = this.sort(items, query);
    return { items: sorted, meta: this.meta(ctx, reference, query, sorted.length) };
  }

  private base(r: SangkatRow) {
    return {
      pcode: r.pcode,
      name: r.name,
      nameKm: r.nameKm,
      khanCode: r.khanCode,
      khanName: r.khanName,
      population: r.population,
      areaKm2: round(r.areaKm2, 3),
      densityPerKm2: r.areaKm2 > 0 ? round(r.population / r.areaKm2, 1) : null,
      places: r.places,
      placesPer10k: round(per10k(r.places, r.population), 2),
      roadKm: round(r.roadKm, 2) ?? 0,
      dataCoverage: r.dataCoverage,
    };
  }

  private signal(r: SangkatRow, reference: Reference) {
    return this.present(opportunitySignal({ places: r.categoryPlaces, population: r.population, coverage: r.dataCoverage, cityPer10k: reference.category!.per10k }));
  }

  private present(s: OpportunitySignal) {
    return {
      level: s.level,
      places: s.places,
      per10k: round(s.per10k, 2),
      cityPer10k: round(s.cityPer10k, 3) as number,
      expectedPlaces: round(s.expectedPlaces, 1),
      gap: round(s.gap, 1),
      ratio: round(s.ratio, 2),
      note: s.note,
    };
  }

  private sort<T extends { name: string; population: number; places: number; placesPer10k: number | null; roadKm: number | null; densityPerKm2: number | null; signal?: { gap: number | null } }>(
    items: T[],
    query: AreaQuery,
  ): T[] {
    const order: SortOrder = query.order ?? (query.sort === 'name' ? 'asc' : 'desc');
    const keyed = items.map((item) => ({
      item,
      name: item.name,
      population: item.population,
      density: item.densityPerKm2,
      places: item.places,
      placesPer10k: item.placesPer10k,
      roadKm: item.roadKm,
      gap: item.signal?.gap ?? null,
    }));
    return sortAreas(keyed, query.sort, order).map((k) => k.item);
  }

  private async load(query: Pick<AreaQuery, 'businessType' | 'subcategories'>) {
    const current = await this.datasets.current();
    const need = (key: string) => {
      const d = current.get(key);
      if (!d) throw new ApiError(503, 'dataset_unavailable', `The ${key} dataset is not loaded.`);
      return d;
    };
    const versions: VersionIds = {
      sangkats: need(DATASET.sangkats).id,
      places: need(DATASET.places).id,
      roads: need(DATASET.roads).id,
      khans: current.get(DATASET.khans)?.id ?? null,
    };
    const subcategories = await this.categories(query, versions.places);
    const rows = await this.repo.sangkats(versions, subcategories);
    const population = rows.reduce((a, r) => a + r.population, 0);
    const places = rows.reduce((a, r) => a + r.places, 0);
    const reference: Reference = { population, places, placesPer10k: round(cityRate(places, population), 3) as number };
    if (subcategories) {
      const categoryPlaces = rows.reduce((a, r) => a + r.categoryPlaces, 0);
      reference.category = { subcategories, places: categoryPlaces, per10k: round(cityRate(categoryPlaces, population), 3) as number };
    }
    return { ctx: { versions, datasets: current, subcategories } as Context, rows, reference };
  }

  private async categories(query: Pick<AreaQuery, 'businessType' | 'subcategories'>, placesVersionId: string): Promise<string[] | null> {
    if (query.businessType && query.subcategories?.length) {
      throw new ApiError(422, 'category_conflict', 'Give either businessType or subcategories, not both.');
    }
    if (query.businessType) {
      const type = await this.types.resolve(query.businessType);
      return type.competitorCategories.length ? [...type.competitorCategories] : null;
    }
    if (query.subcategories?.length) {
      const known = new Set(await this.repo.knownSubcategories(placesVersionId));
      const unknown = query.subcategories.filter((s) => !known.has(s));
      if (unknown.length) throw new ApiError(422, 'subcategory_unknown', `Unknown sub-categories: ${unknown.join(', ')}.`);
      return query.subcategories;
    }
    return null;
  }

  private meta(ctx: Context, reference: Reference, query: AreaQuery | Pick<AreaQuery, 'businessType' | 'subcategories'>, count: number) {
    const notes = [...NOTES];
    if (ctx.subcategories) {
      notes.push(
        'The opportunity signal compares places per 10,000 residents with the citywide rate for the same kinds of place. It is a signal to look into, not proof of unmet demand, and it gives no verdict where coverage is Low or the population is very small.',
      );
    }
    notes.push(KHAN_NOTE);
    const provenance = [DATASET.sangkats, DATASET.places, DATASET.population, DATASET.roads]
      .map((name) => ctx.datasets.get(name))
      .filter((d): d is DatasetInfo => Boolean(d))
      .map(toProvenance);
    return {
      count,
      classes: CLASSES,
      reference,
      notes,
      attribution: SANGKAT_ATTRIBUTION,
      provenance,
      ...('sort' in query ? { sort: query.sort, order: query.order ?? (query.sort === 'name' ? 'asc' : 'desc') } : {}),
    };
  }
}
