import { combine } from './combine.js';
import {
  accessibilityFactor,
  competitionFactor,
  facilitiesFactor,
  populationFactor,
  targetFactor,
} from './factors.js';
import { DEFAULT_RADIUS_M, isSupportedRadius } from './radius.js';
import { DEFAULT_WEIGHTS, MODEL_VERSION } from './weights.js';
import {
  FACTOR_KEYS,
  type Confidence,
  type ConfidenceReason,
  type FactorKey,
  type FactorResult,
  type FactorScore,
  type ScoreResult,
  type ScoringInput,
  type Weights,
} from './types.js';

const THIN_CONFIDENCE_CITYWIDE = 60;

export function normalizeRadius(radius: number): number {
  return isSupportedRadius(radius) ? radius : DEFAULT_RADIUS_M;
}

export function scoreFactors(input: ScoringInput): Record<FactorKey, FactorScore> {
  const radius = normalizeRadius(input.radius);
  return {
    population: populationFactor(input.population, radius, input.populationReference),
    target: targetFactor(input.target),
    competition: competitionFactor(input.competition),
    accessibility: accessibilityFactor(input.accessibility),
    facilities: facilitiesFactor(input.facilities),
  };
}

function assess(
  input: ScoringInput,
  missingCount: number,
): { confidence: Confidence; reason: ConfidenceReason; thin: ScoreResult['thinCoverage'] } {
  const thin: ScoreResult['thinCoverage'] = [];
  const { competition, target } = input;
  if (competition.configured && competition.citywideTotal !== null && competition.citywideTotal < THIN_CONFIDENCE_CITYWIDE) {
    thin.push('competitors');
  }
  if (target.configured && target.citywideTotal !== null && target.citywideTotal < THIN_CONFIDENCE_CITYWIDE) {
    thin.push('customerMagnets');
  }

  let confidence: Confidence;
  let reason: ConfidenceReason;
  if (missingCount === 0 && !thin.length) {
    confidence = 'high';
    reason = 'all-open-data';
  } else if (missingCount === 0) {
    confidence = 'medium';
    reason = 'thin-osm';
  } else if (missingCount === 1) {
    confidence = 'medium';
    reason = 'one-factor-missing';
  } else {
    confidence = 'low';
    reason = 'many-factors-missing';
  }
  if (confidence === 'high' && !input.typeTuned) {
    confidence = 'medium';
    reason = 'custom-generic-model';
  }
  return { confidence, reason, thin };
}

export function scorePoint(input: ScoringInput, weights: Weights = DEFAULT_WEIGHTS): ScoreResult {
  const scores = scoreFactors(input);
  const values = Object.fromEntries(FACTOR_KEYS.map((k) => [k, scores[k].value])) as Record<FactorKey, number | null>;
  const combined = combine(values, weights);

  const factors: FactorResult[] = FACTOR_KEYS.map((key) => ({
    key,
    ...scores[key],
    weight: weights[key],
    effectiveWeight: combined.effectiveWeights[key],
    contribution: combined.effectiveWeights[key] * (scores[key].value ?? 0),
  }));

  const { confidence, reason, thin } = assess(input, combined.missing.length);

  return {
    modelVersion: MODEL_VERSION,
    radius: normalizeRadius(input.radius),
    score: combined.score,
    coverage: combined.coverage,
    factors,
    missingFactors: combined.missing,
    confidence,
    confidenceReason: reason,
    thinCoverage: thin,
  };
}
