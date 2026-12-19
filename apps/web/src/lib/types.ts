export type FactorKey = 'population' | 'target' | 'competition' | 'accessibility' | 'facilities';
export const FACTOR_KEYS: FactorKey[] = ['population', 'target', 'competition', 'accessibility', 'facilities'];

export interface BusinessType {
  id: string;
  name: string;
  parentCategory: string | null;
  competitorCategories: string[];
  driverCategories: string[];
  customerSegments: string[];
  isTuned: boolean;
  weights: Record<FactorKey, number>;
}

export interface MissingReason {
  code: string;
  citywideTotal?: number;
}

export interface FactorView {
  score: number | null;
  status: 'ok' | 'missing';
  weight: number;
  effectiveWeight: number;
  raw: unknown;
  flags: string[];
  missingReason: MissingReason | null;
}

export interface Warning {
  code: string;
  message: string;
  factor?: FactorKey;
}

export interface ProvenanceEntry {
  dataset: string;
  source: string;
  version: string | null;
  licence: string | null;
  retrievedAt: string;
  mode: string;
  class: 'open';
  limitations: string | null;
}

export interface NearbyPlace {
  name: string | null;
  subcategory: string;
  distanceM: number;
  lng: number;
  lat: number;
}

export interface AnalysisResult {
  id: string;
  /** Set for demo candidates ("Demo candidate: Sen Sok"). */
  label?: string | null;
  class: 'calculated';
  modelVersion: string;
  location: { lng: number; lat: number };
  radiusM: number;
  khan: { code: string; name: string } | null;
  businessType: { id: string; name: string; isTuned: boolean };
  total: number | null;
  coverage: number;
  confidence: 'high' | 'medium' | 'low';
  confidenceReason: string;
  factors: Record<FactorKey, FactorView>;
  weights: Record<FactorKey, number>;
  missingFactors: FactorKey[];
  context: { competitors: NearbyPlace[]; customerMagnets: NearbyPlace[] };
  warnings: Warning[];
  provenance: ProvenanceEntry[];
}

export interface ComparisonItem {
  rank: number;
  analysisId: string;
  label: string;
  location?: { lng: number; lat: number };
  khan: { code: string; name: string } | null;
  radiusM: number;
  total: number | null;
  confidence: string;
  gapToLeader: number | null;
  factors: Record<FactorKey, { score: number | null; status: 'ok' | 'missing'; gapToLeader: number | null }>;
  missingFactors: FactorKey[];
}

export interface ComparisonResult {
  id: string;
  name?: string | null;
  createdAt?: string;
  preferredAnalysisId?: string | null;
  factorSpread?: Record<
    FactorKey,
    { bestAnalysisId: string | null; worstAnalysisId: string | null; spread: number | null }
  >;
  weights: Record<FactorKey, number>;
  leaderAnalysisId: string | null;
  gapToSecond: number | null;
  items: ComparisonItem[];
  notes: Array<{ code: string; message: string }>;
}

export interface ExplainResult {
  answer: string;
  citedFields: string[];
  caveats: string[];
  provider: 'rules' | 'llm';
  intent: string;
  fallback: { from: string; reason: string } | null;
}

export interface DatasetInfo {
  dataset: string;
  source: string;
  version: string | null;
  licence: string | null;
  retrievedAt: string;
  mode: string;
  rowCount: number;
  limitations: string | null;
}

export interface PlaceHit {
  name: string;
  category: string | null;
  subcategory: string | null;
  lng: number;
  lat: number;
}

export interface PlaceSearch {
  items: PlaceHit[];
  meta: { class: string; source: string; licence: string | null; version: string; retrievedAt: string };
}

export interface LayerCollection {
  type: 'FeatureCollection';
  features: GeoJSON.Feature[];
  meta: { count: number; truncated: boolean; source: string; licence: string | null; retrievedAt: string };
}
