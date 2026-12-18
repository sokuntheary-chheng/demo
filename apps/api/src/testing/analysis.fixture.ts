import { FACTOR_KEYS, scorePoint, DEFAULT_WEIGHTS, type CityReference, type CountEvidence, type FactorKey, type ScoringInput } from '@where2open/scoring';
import type { AnalysisResult, FactorView } from '../analysis/analysis.types.js';
import { buildWarnings } from '../analysis/warnings.js';

const REF: CityReference = { p10: 0, p50: 2, p75: 8, p90: 18, p98: 40, n: 400 };
const counts = (count: number | null, over: Partial<CountEvidence> = {}): CountEvidence => ({
  configured: true, count, citywideTotal: 1000, reference: REF, ...over,
});

export function evidence(over: Partial<ScoringInput> = {}): ScoringInput {
  return {
    radius: 1000,
    typeTuned: true,
    population: 50000,
    target: counts(10),
    competition: counts(10),
    accessibility: { road: { distanceM: 40, classIndex: 2 }, roadLengthM: 3000, roadLengthReference: REF, busCount: 4, busReference: REF },
    facilities: counts(30),
    ...over,
  };
}

export function analysisFrom(id: string, input: ScoringInput, over: Partial<AnalysisResult> = {}): AnalysisResult {
  const scored = scorePoint(input, DEFAULT_WEIGHTS);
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
  return {
    id,
    label: null,
    class: 'calculated',
    modelVersion: scored.modelVersion,
    createdAt: '2026-12-10T00:00:00.000Z',
    location: { lng: 104.9255, lat: 11.5528 },
    radiusM: scored.radius,
    khan: { code: 'boeng_keng_kang', name: 'Boeng Keng Kang' },
    businessType: { id: 'specialty-cafe', name: 'Specialty Café', isTuned: true },
    total: scored.score,
    coverage: scored.coverage,
    confidence: scored.confidence,
    confidenceReason: scored.confidenceReason,
    factors,
    weights: { ...DEFAULT_WEIGHTS },
    missingFactors: scored.missingFactors,
    context: {
      competitors: [
        { name: 'Cafe One', subcategory: 'cafe', distanceM: 29, lng: 104.9, lat: 11.5 },
        { name: null, subcategory: 'cafe', distanceM: 54, lng: 104.9, lat: 11.5 },
      ],
      customerMagnets: [],
    },
    warnings: buildWarnings(scored),
    provenance: [
      { dataset: 'places', source: 'OpenStreetMap contributors', version: '2026-11-24', licence: 'ODbL 1.0', retrievedAt: '2026-11-24', mode: 'bundled', class: 'open', limitations: 'OSM coverage is contributor-generated and uneven.' },
    ],
    ...over,
  };
}

export const ID_A = '11111111-1111-4111-8111-111111111111';
export const ID_B = '22222222-2222-4222-8222-222222222222';
export const ID_C = '33333333-3333-4333-8333-333333333333';

/** Strong site, weaker site (thin competition data), and a site in a sparse area. */
export function sampleAnalyses() {
  const a = analysisFrom(ID_A, evidence({ population: 90000, target: counts(40), competition: counts(18), facilities: counts(40) }));
  const b = analysisFrom(ID_B, evidence({ population: 30000, target: counts(12), competition: counts(2), facilities: counts(10) }), {
    khan: { code: 'toul_kork', name: 'Toul Kork' },
  });
  const c = analysisFrom(ID_C, evidence({ population: null, target: counts(3), competition: counts(0) }), { khan: null });
  return { a, b, c };
}

export { FACTOR_KEYS };
