export const FACTOR_KEYS = ['population', 'target', 'competition', 'accessibility', 'facilities'] as const;
export type FactorKey = (typeof FACTOR_KEYS)[number];

export type Weights = Record<FactorKey, number>;

export interface CityReference {
  p10: number;
  p50: number;
  p75: number;
  p90: number;
  p98: number;
  n: number;
}

export interface CountEvidence {
  configured: boolean;
  count: number | null;
  citywideTotal: number | null;
  reference: CityReference | null;
}

export interface RoadEvidence {
  distanceM: number | null;
  classIndex: number | null;
}

export interface AccessibilityEvidence {
  road: RoadEvidence | null;
  roadLengthM: number | null;
  roadLengthReference: CityReference | null;
  busCount: number | null;
  busReference: CityReference | null;
}

export interface ScoringInput {
  radius: number;
  typeTuned: boolean;
  population: number | null;
  /** City percentiles of residents within the radius. Needed only for radii without fixed 0proto bounds. */
  populationReference?: CityReference | null;
  target: CountEvidence;
  competition: CountEvidence;
  accessibility: AccessibilityEvidence;
  facilities: CountEvidence;
}

export type MissingReasonCode = 'no-data' | 'no-types-configured' | 'thin-coverage' | 'no-variation' | 'no-reference';

export interface MissingReason {
  code: MissingReasonCode;
  citywideTotal?: number;
}

export type FactorFlag = 'none-mapped' | 'crowded';

export interface AccessibilityRaw {
  roadM: number | null;
  roadKm: number | null;
  bus: number | null;
}

export interface FactorScore {
  status: 'real' | 'missing';
  value: number | null;
  raw: number | AccessibilityRaw | null;
  missingReason: MissingReason | null;
  flags: FactorFlag[];
}

export interface FactorResult extends FactorScore {
  key: FactorKey;
  weight: number;
  effectiveWeight: number;
  contribution: number;
}

export type Confidence = 'high' | 'medium' | 'low';
export type ConfidenceReason = 'all-open-data' | 'thin-osm' | 'one-factor-missing' | 'many-factors-missing' | 'custom-generic-model';

export interface ScoreResult {
  modelVersion: string;
  radius: number;
  score: number | null;
  coverage: number;
  factors: FactorResult[];
  missingFactors: FactorKey[];
  confidence: Confidence;
  confidenceReason: ConfidenceReason;
  thinCoverage: Array<'competitors' | 'customerMagnets'>;
}

export interface CombineResult {
  score: number | null;
  coverage: number;
  effectiveWeights: Record<FactorKey, number>;
  missing: FactorKey[];
}
