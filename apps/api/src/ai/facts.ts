import { FACTOR_KEYS, type FactorKey } from '@where2open/scoring';
import type { AnalysisResult, ProvenanceEntry } from '../analysis/analysis.types.js';
import { compareAnalyses } from '../comparison/compare.js';

const LETTERS = ['A', 'B', 'C', 'D'];
const COMPETITOR_LIMIT = 5;

export interface SiteFacts {
  label: string;
  analysisId: string;
  khan: string | null;
  radiusM: number;
  total: number | null;
  confidence: string;
  factors: Record<
    FactorKey,
    { score: number | null; status: 'ok' | 'missing'; weight: number; raw: unknown; flags: string[]; missingReason: string | null }
  >;
  missingFactors: FactorKey[];
  competitors: Array<{ name: string | null; distanceM: number }>;
  warnings: Array<{ code: string; message: string }>;
}

export interface ComparisonFacts {
  ranking: Array<{ label: string; rank: number; total: number | null; gapToLeader: number | null }>;
  leaderLabel: string | null;
  gapToSecond: number | null;
  leaderVsSecond: Record<FactorKey, number | null>;
  notes: string[];
}

/** What the run itself did. Only numbers and names the run stored, so the advisor can explain how an analysis was made. */
export interface RunFacts {
  name: string;
  /** What the owner wrote about the business. User-entered text, never a source of figures about the city. */
  description: string | null;
  kind: 'search' | 'evaluate';
  radiusM: number | null;
  cellM: number;
  accessM: number;
  spacingM: number;
  cells: { total: number; water: number; noRoad: number; kept: number; scored: number } | null;
  topSites: number | null;
  coverage: 'high' | 'medium' | 'low' | null;
  weights: Record<string, number> | null;
  datasets: string[];
  existing: {
    score: number | null;
    residents: number | null;
    competitors: number | null;
    competitorsPer10k: number | null;
    betterAlternatives: number;
    bestAlternativeScore: number | null;
  } | null;
}

export interface Facts {
  scoreScale: 100;
  businessType: string;
  modelVersion: string;
  sites: SiteFacts[];
  comparison: ComparisonFacts | null;
  provenance: ProvenanceEntry[];
  run?: RunFacts;
}

/** Raw evidence is rounded here so that every number an answer prints is a number that exists in the facts. */
function roundRaw(raw: unknown): unknown {
  if (typeof raw === 'number') return Math.round(raw);
  if (raw && typeof raw === 'object') {
    const r = raw as { roadM: number | null; roadKm: number | null; bus: number | null };
    return {
      roadM: r.roadM === null ? null : Math.round(r.roadM),
      roadKm: r.roadKm === null ? null : Math.round(r.roadKm * 10) / 10,
      bus: r.bus,
    };
  }
  return raw;
}

export function buildFacts(analyses: AnalysisResult[], run?: RunFacts): Facts {
  const first = analyses[0];
  const sites: SiteFacts[] = analyses.map((a, i) => ({
    label: `Site ${LETTERS[i]}`,
    analysisId: a.id,
    khan: a.khan?.name ?? null,
    radiusM: a.radiusM,
    total: a.total,
    confidence: a.confidence,
    factors: Object.fromEntries(
      FACTOR_KEYS.map((k) => {
        const f = a.factors[k];
        return [k, { score: f.score, status: f.status, weight: f.weight, raw: roundRaw(f.raw), flags: f.flags, missingReason: f.missingReason?.code ?? null }];
      }),
    ) as SiteFacts['factors'],
    missingFactors: a.missingFactors,
    competitors: a.context.competitors.slice(0, COMPETITOR_LIMIT).map((c) => ({ name: c.name, distanceM: c.distanceM })),
    warnings: a.warnings.map((w) => ({ code: w.code, message: w.message })),
  }));

  let comparison: ComparisonFacts | null = null;
  if (analyses.length > 1) {
    const cmp = compareAnalyses(analyses);
    const label = (id: string) => sites.find((s) => s.analysisId === id)!.label;
    const [lead, second] = cmp.items;
    comparison = {
      ranking: cmp.items.map((i) => ({ label: label(i.analysisId), rank: i.rank, total: i.total, gapToLeader: i.gapToLeader })),
      leaderLabel: cmp.leaderAnalysisId ? label(cmp.leaderAnalysisId) : null,
      gapToSecond: cmp.gapToSecond,
      leaderVsSecond: Object.fromEntries(
        FACTOR_KEYS.map((k) => {
          const a = lead.factors[k].score;
          const b = second.factors[k].score;
          return [k, a !== null && b !== null ? a - b : null];
        }),
      ) as Record<FactorKey, number | null>,
      notes: cmp.notes.map((n) => n.message),
    };
  }

  return {
    scoreScale: 100,
    businessType: first.businessType.name,
    modelVersion: first.modelVersion,
    sites,
    comparison,
    provenance: first.provenance,
    ...(run ? { run } : {}),
  };
}

export function lookup(facts: unknown, path: string): unknown {
  let cur: unknown = facts;
  for (const part of path.split('.')) {
    if (cur === null || typeof cur !== 'object') return undefined;
    cur = (cur as Record<string, unknown>)[part];
  }
  return cur;
}

const NUMBER = /\d+(?:\.\d+)?/g;

/** Every number appearing anywhere in the facts (also inside strings), as normalized strings. */
export function numbersInFacts(facts: unknown): Set<string> {
  const out = new Set<string>();
  const walk = (v: unknown) => {
    if (typeof v === 'number') {
      const abs = Math.abs(v);
      out.add(String(abs));
      out.add(String(Math.round(abs)));
      out.add((Math.round(abs * 10) / 10).toString());
    } else if (typeof v === 'string') {
      for (const m of v.match(NUMBER) ?? []) out.add(String(Number(m)));
    } else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') Object.values(v).forEach(walk);
  };
  walk(facts);
  return out;
}

/** Numbers printed in a piece of text. Thousands separators are removed first. */
export function numbersInText(text: string): string[] {
  return (text.replace(/(\d),(\d{3})/g, '$1$2').match(NUMBER) ?? []).map((m) => String(Number(m)));
}

export function ungroundedNumbers(text: string, facts: unknown): string[] {
  const allowed = numbersInFacts(facts);
  return numbersInText(text).filter((n) => !allowed.has(n));
}
