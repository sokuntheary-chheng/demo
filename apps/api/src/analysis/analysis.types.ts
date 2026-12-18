import type { Confidence, ConfidenceReason, FactorFlag, FactorKey, MissingReason } from '@where2open/scoring';

export interface Warning {
  code: string;
  message: string;
  factor?: FactorKey;
}

export interface FactorView {
  score: number | null;
  status: 'ok' | 'missing';
  weight: number;
  effectiveWeight: number;
  raw: unknown;
  flags: FactorFlag[];
  missingReason: MissingReason | null;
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

export interface NearbyView {
  name: string | null;
  subcategory: string;
  distanceM: number;
  lng: number;
  lat: number;
}

export interface AnalysisResult {
  id: string;
  /** Set only for demo candidates ("Demo candidate: Sen Sok"); null for analyses a visitor made. */
  label: string | null;
  class: 'calculated';
  modelVersion: string;
  createdAt: string;
  location: { lng: number; lat: number };
  radiusM: number;
  khan: { code: string; name: string } | null;
  businessType: { id: string; name: string; isTuned: boolean };
  total: number | null;
  coverage: number;
  confidence: Confidence;
  confidenceReason: ConfidenceReason;
  factors: Record<FactorKey, FactorView>;
  weights: Record<FactorKey, number>;
  missingFactors: FactorKey[];
  context: { competitors: NearbyView[]; customerMagnets: NearbyView[] };
  warnings: Warning[];
  provenance: ProvenanceEntry[];
}
