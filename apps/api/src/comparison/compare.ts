import { FACTOR_KEYS, rankByWeights, type Confidence, type FactorKey, type Weights } from '@where2open/scoring';
import type { AnalysisResult } from '../analysis/analysis.types.js';

const CLOSE_CALL_POINTS = 4;
const LETTERS = ['A', 'B', 'C', 'D'];

export interface ComparisonNote {
  code: string;
  message: string;
}

export interface ComparisonItem {
  rank: number;
  analysisId: string;
  label: string;
  location: { lng: number; lat: number };
  khan: { code: string; name: string } | null;
  radiusM: number;
  total: number | null;
  confidence: Confidence;
  gapToLeader: number | null;
  factors: Record<FactorKey, { score: number | null; status: 'ok' | 'missing'; gapToLeader: number | null }>;
  missingFactors: FactorKey[];
}

export interface FactorSpread {
  bestAnalysisId: string | null;
  worstAnalysisId: string | null;
  spread: number | null;
}

export interface ComparisonBody {
  class: 'calculated';
  modelVersion: string;
  businessType: { id: string; name: string; isTuned: boolean };
  weights: Weights;
  leaderAnalysisId: string | null;
  gapToSecond: number | null;
  items: ComparisonItem[];
  factorSpread: Record<FactorKey, FactorSpread>;
  notes: ComparisonNote[];
}

export type ComparisonCompatibility = { ok: true } | { ok: false; code: string; message: string };

export function checkCompatible(analyses: AnalysisResult[]): ComparisonCompatibility {
  const first = analyses[0];
  if (analyses.some((a) => a.businessType.id !== first.businessType.id)) {
    return { ok: false, code: 'mixed_business_types', message: 'Only analyses for the same business type can be compared.' };
  }
  if (analyses.some((a) => a.modelVersion !== first.modelVersion)) {
    return { ok: false, code: 'mixed_model_versions', message: 'These analyses were scored with different model versions.' };
  }
  if (analyses.some((a) => FACTOR_KEYS.some((k) => a.weights[k] !== first.weights[k]))) {
    return { ok: false, code: 'mixed_weights', message: 'These analyses used different weights.' };
  }
  return { ok: true };
}

/** Pure: ranks stored analyses and describes how they differ. Never recomputes a factor score. */
export function compareAnalyses(analyses: AnalysisResult[]): ComparisonBody {
  const first = analyses[0];
  const ranked = rankByWeights(
    analyses.map((a) => ({
      id: a.id,
      factors: Object.fromEntries(FACTOR_KEYS.map((k) => [k, a.factors[k].score])) as Record<FactorKey, number | null>,
    })),
    first.weights,
  );
  const byId = new Map(analyses.map((a, index) => [a.id, { a, label: `Site ${LETTERS[index]}` }]));
  const leaderFactors = (key: FactorKey): number | null => {
    const lead = ranked[0] && byId.get(ranked[0].id)!.a.factors[key].score;
    return lead ?? null;
  };

  const items: ComparisonItem[] = ranked.map((r) => {
    const { a, label } = byId.get(r.id)!;
    return {
      rank: r.rank,
      analysisId: a.id,
      label,
      location: a.location,
      khan: a.khan,
      radiusM: a.radiusM,
      total: a.total,
      confidence: a.confidence,
      gapToLeader: r.gapToLeader,
      factors: Object.fromEntries(
        FACTOR_KEYS.map((k) => {
          const score = a.factors[k].score;
          const lead = leaderFactors(k);
          return [k, { score, status: a.factors[k].status, gapToLeader: score !== null && lead !== null ? lead - score : null }];
        }),
      ) as ComparisonItem['factors'],
      missingFactors: a.missingFactors,
    };
  });

  const factorSpread = Object.fromEntries(
    FACTOR_KEYS.map((k) => {
      const scored = analyses.filter((a) => a.factors[k].score !== null);
      if (scored.length < 2) return [k, { bestAnalysisId: null, worstAnalysisId: null, spread: null }];
      const sorted = [...scored].sort((x, y) => (y.factors[k].score as number) - (x.factors[k].score as number));
      const best = sorted[0];
      const worst = sorted[sorted.length - 1];
      return [k, { bestAnalysisId: best.id, worstAnalysisId: worst.id, spread: (best.factors[k].score as number) - (worst.factors[k].score as number) }];
    }),
  ) as Record<FactorKey, FactorSpread>;

  const notes: ComparisonNote[] = [];
  const gapToSecond = ranked.length > 1 && ranked[0].total !== null && ranked[1].total !== null ? ranked[0].total - ranked[1].total : null;
  if (gapToSecond !== null && gapToSecond <= CLOSE_CALL_POINTS) {
    notes.push({
      code: 'close_call',
      message: `The top two are within ${gapToSecond} points, so price, visits and local knowledge matter more than the score.`,
    });
  }
  if (new Set(analyses.map((a) => a.radiusM)).size > 1) {
    notes.push({ code: 'mixed_radius', message: 'These analyses use different radii, so counts and population are not like for like.' });
  }
  const missingSets = new Set(analyses.map((a) => [...a.missingFactors].sort().join(',')));
  if (missingSets.size > 1) {
    notes.push({
      code: 'different_missing_factors',
      message: 'Some sites are missing factors that others have. Their totals rest on different evidence and are not fully comparable.',
    });
  }
  if (analyses.some((a) => a.total === null)) {
    notes.push({ code: 'no_total', message: 'At least one site has no score because no factor had usable data.' });
  }
  notes.push({
    code: 'suitability_only',
    message: 'The score measures location suitability from open data. It does not know rent, lease terms or how the business will perform.',
  });

  return {
    class: 'calculated',
    modelVersion: first.modelVersion,
    businessType: first.businessType,
    weights: first.weights,
    leaderAnalysisId: ranked[0]?.total !== null && ranked[0] ? ranked[0].id : null,
    gapToSecond,
    items,
    factorSpread,
    notes,
  };
}
