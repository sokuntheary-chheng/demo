import {
  REPORT_SCHEMA_VERSION,
  type CatchmentView,
  type CoverageLevel,
  type DraftInputs,
  type ReportArea,
  type ReportData,
  type ReportFactor,
  type ReportPlace,
  type ReportSite,
  type ReportSource,
  type RunKind,
  type RunSummary,
  type SiteAreaView,
} from '@where2open/contracts';
import { FACTOR_KEYS, type FactorKey } from '@where2open/scoring';
import type { AnalysisResult } from '../analysis/analysis.types.js';
import { factorLists } from '../runs/existing.js';

/** What every report says about the limits of the score. The same list is printed in the PDF and shown in the preview. */
export const LIMITATIONS = [
  'The score measures location suitability from open data. It is not a forecast of sales, profit or success, and it does not know rent, lease terms or how the business will be run.',
  'OpenStreetMap coverage is uneven: a mapped place is not proof that it is open, and a missing place is not proof that nothing is there.',
  'Population is a modelled WorldPop estimate of residents, not a live count and not foot traffic. Age, income and other demographics are not in the data.',
  'Only major roads are mapped, so local streets are not counted when judging access.',
  'The factor weights are presets for the business type. They are heuristics and have not been validated against real sales.',
  'Candidate sites are squares of a regular grid. Squares whose centre is on water, or with no major road within 300 m, were dropped. The water layer is not a flood-risk measure.',
];

const CONFIDENCE_TEXT: Record<string, string> = {
  'all-open-data': 'All five factors come from open data.',
  'thin-osm': 'All five factors are present, but OpenStreetMap is thin for some place types.',
  'one-factor-missing': 'One factor had no usable data and was left out.',
  'many-factors-missing': 'Several factors had no usable data, so this rests on partial evidence.',
  'custom-generic-model': 'This business type uses a generic model.',
};

const MISSING_TEXT: Record<string, string> = {
  'no-data': 'the required data is not loaded',
  'no-types-configured': 'this business type has no place types defined for it',
  'thin-coverage': 'too few places of this kind are mapped citywide',
  'no-variation': 'the city data has too little variation to scale it',
  'no-reference': 'no city reference could be computed',
};

const COMPETITOR_LIMIT = 5;
const n = (value: number) => Math.round(value).toLocaleString('en-US');

/** One plain sentence that says which number a factor score rests on. */
export function factorEvidence(radiusM: number, key: FactorKey, raw: unknown, missingCode: string | null): string {
  if (raw === null || raw === undefined) return `Left out: ${MISSING_TEXT[missingCode ?? ''] ?? 'there is no usable data'}.`;
  switch (key) {
    case 'population':
      return `About ${n(raw as number)} residents within ${radiusM} m (WorldPop 2020 estimate).`;
    case 'target':
      return `${n(raw as number)} customer-magnet places within ${radiusM} m.`;
    case 'competition':
      return `${n(raw as number)} mapped competitors within ${radiusM} m.`;
    case 'facilities':
      return `${n(raw as number)} mapped commercial places within ${radiusM} m.`;
    case 'accessibility': {
      const a = raw as { roadM: number | null; roadKm: number | null; bus: number | null };
      const parts = [a.roadM === null ? 'No mapped major road within 500 m' : `Nearest major road ${n(a.roadM)} m away`];
      if (a.roadKm !== null) parts.push(`${a.roadKm.toFixed(1)} km of major road within ${radiusM} m`);
      if (a.bus !== null) parts.push(`${a.bus} mapped bus stops`);
      return `${parts.join(', ')}.`;
    }
  }
}

function places(list: AnalysisResult['context']['competitors']): ReportPlace[] {
  return list.slice(0, COMPETITOR_LIMIT).map((p) => ({ name: p.name, distanceM: Math.round(p.distanceM) }));
}

export interface SiteInput {
  rank: number;
  label: string;
  result: AnalysisResult;
  catchments: CatchmentView[];
  /** The sangkat the site lies in, or null when it is outside every sangkat or could not be worked out. */
  area?: SiteAreaView | null;
}

/** What the report keeps of the area: the numbers and the words that explain them, never anything that feeds a score. */
export function toReportArea(view: SiteAreaView): ReportArea {
  return {
    name: view.name,
    nameKm: view.nameKm,
    khan: view.khan.name,
    khanNote: view.khan.note,
    population: view.population,
    densityPerKm2: view.densityPerKm2,
    places: view.places,
    placesPer10k: view.placesPer10k,
    roadKm: view.roadKm,
    coverage: view.dataCoverage,
    signal: view.signal ? view.signal.note : null,
    notes: view.notes,
  };
}

export function toReportSite({ rank, label, result, catchments, area }: SiteInput): ReportSite {
  const factors: ReportFactor[] = FACTOR_KEYS.map((key) => {
    const f = result.factors[key];
    return {
      key,
      score: f.status === 'missing' ? null : f.score,
      weight: f.weight,
      effectiveWeight: f.effectiveWeight,
      status: f.status,
      evidence: factorEvidence(result.radiusM, key, f.status === 'missing' ? null : f.raw, f.missingReason?.code ?? null),
    };
  });
  const lists = factorLists(Object.fromEntries(FACTOR_KEYS.map((k) => [k, result.factors[k].score])));
  return {
    rank,
    label,
    khan: result.khan?.name ?? null,
    lng: result.location.lng,
    lat: result.location.lat,
    score: result.total,
    confidence: result.confidence,
    confidenceReason: CONFIDENCE_TEXT[result.confidenceReason] ?? '',
    factors,
    strengths: lists.strengths,
    weaknesses: lists.weaknesses,
    competitors: places(result.context.competitors),
    magnets: places(result.context.customerMagnets),
    catchments,
    warnings: result.warnings.map((w) => ({ code: w.code, message: w.message })),
    area: area ? toReportArea(area) : null,
  };
}

export interface BuildInput {
  version: number;
  now: Date;
  business: { name: string; type: string; description?: string | null };
  run: {
    id: string;
    name: string;
    kind: RunKind;
    createdAt: Date;
    completedAt: Date | null;
    summary: RunSummary;
    inputs: DraftInputs;
  };
  districtName: string | null;
  yourLocation: SiteInput | null;
  sites: SiteInput[];
}

/** Freezes a finished run into one document. Later changes to the data or the weights never alter a report that exists. */
export function buildReportData(input: BuildInput): ReportData {
  const { run, now } = input;
  const summary = run.summary;
  const first = input.yourLocation?.result ?? input.sites[0]?.result;
  const sources: ReportSource[] = (first?.provenance ?? []).map((p) => ({
    dataset: p.dataset,
    source: p.source,
    version: p.version,
    licence: p.licence,
    retrievedAt: p.retrievedAt,
    limitations: p.limitations,
  }));
  const existing = summary.existing;
  const withArea = [input.yourLocation, ...input.sites].find((s) => s?.area)?.area ?? null;
  return {
    schema: REPORT_SCHEMA_VERSION,
    generatedAt: now.toISOString(),
    version: input.version,
    title: `${run.name}: report v${input.version}`,
    business: input.business,
    run: {
      id: run.id,
      name: run.name,
      kind: run.kind,
      radiusM: summary.radiusM ?? run.inputs.preferences?.radiusM ?? null,
      district: input.districtName,
      city: 'Phnom Penh',
      createdAt: run.createdAt.toISOString(),
      completedAt: run.completedAt?.toISOString() ?? null,
      weights: summary.weights ?? null,
      coverage: (summary.coverage ?? null) as CoverageLevel | null,
      cells: summary.cells ?? null,
    },
    yourLocation: input.yourLocation ? toReportSite(input.yourLocation) : null,
    existing: existing
      ? {
          score: existing.score,
          confidence: existing.confidence,
          khan: existing.khan,
          residents: existing.residents,
          competitors: existing.competitors,
          competitorsPer10k: existing.competitorsPer10k,
          betterAlternatives: existing.betterAlternatives,
          bestAlternativeScore: existing.bestAlternativeScore,
        }
      : null,
    sites: input.sites.map(toReportSite),
    sources,
    areaSources: withArea ? withArea.provenance.map((p) => ({ ...p })) : [],
    areaAttribution: withArea?.attribution ?? null,
    limitations: LIMITATIONS,
  };
}
