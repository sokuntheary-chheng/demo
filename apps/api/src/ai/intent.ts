import { FACTOR_KEYS, type FactorKey } from '@where2open/scoring';

export type Intent = 'explain' | 'weak_factor' | 'compare' | 'what_if' | 'competitors' | 'limitations' | 'run_info' | 'unsupported' | 'help';

export const FACTOR_WORDS: Record<FactorKey, RegExp> = {
  population: /\b(population|residents?|people|density)\b/i,
  target: /\b(target|customers?|magnets?|students?|universit\w*|schools?|offices?)\b/i,
  competition: /\b(competition|competitors?|rivals?|saturat\w*|crowded)\b/i,
  accessibility: /\b(accessibility|access|roads?|bus|transit|transport)\b/i,
  facilities: /\b(facilities|facility|amenit\w*|commercial|shops?)\b/i,
};

export function mentionedFactor(question: string): FactorKey | null {
  return FACTOR_KEYS.find((k) => FACTOR_WORDS[k].test(question)) ?? null;
}

export function mentionedSite(question: string, siteCount: number): number | null {
  const m = /\bsite\s*([a-d])\b/i.exec(question);
  if (!m) return null;
  const index = m[1].toUpperCase().charCodeAt(0) - 65;
  return index < siteCount ? index : null;
}

const RUN_QUESTION = /\b(how many (sites|places|cells|candidates|locations|squares)|how (was|were|did you|do you)\b.*\b(made|analy[sz]e\w*|chosen|picked|ranked|found|scored|search\w*)|candidate grid|search area|method\w*)\b/;

/** `hasRun` is true only for an analysis run: a guest question about a point never asks how a run was made. */
export function classify(question: string, siteCount: number, hasRun = false): Intent {
  const q = question.trim().toLowerCase();
  if (!q || /\b(help|what can you|how do you work)\b/.test(q)) return 'help';
  if (/\b(rent|price|afford|budget|cost|lease|profit|revenue|sales|income|roi|break.?even|where should i open|ideas?)\b/.test(q)) return 'unsupported';
  if (hasRun && RUN_QUESTION.test(q)) return 'run_info';
  if (/\b(limit\w*|caveats?|reliab\w*|trust|accura\w*|sources?|licen[cs]e\w*|coverage|data quality|missing|openstreetmap|osm|worldpop)\b/.test(q)) return 'limitations';
  if (/\b(what if|weights?|matters? more|prioriti[sz]e|emphasi[sz]e|care more)\b/.test(q)) return 'what_if';
  const factor = mentionedFactor(q);
  if (factor && /\b(why|low|weak|poor|bad|high|strong|score|rate[sd]?|explain)\b/.test(q)) return 'weak_factor';
  if (/\b(competitors?|rivals?)\b/.test(q)) return 'competitors';
  if (siteCount > 1 && /\b(compare|better|best|which|rank\w*|versus|vs\.?|than|choose|decide|shortlist|ahead|win\w*)\b/.test(q)) return 'compare';
  if (/\b(why|explain|score|factor|strengths?|risks?|concerns?|caution|how)\b/.test(q)) return 'explain';
  return 'help';
}
