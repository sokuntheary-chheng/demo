import type { AnalysisResult } from './types';
import { PIN_LETTERS } from './format';

export interface Site {
  key: string;
  letter: string;
  lng: number;
  lat: number;
  radiusM: number;
  typeId: string;
  status: 'loading' | 'ready' | 'error';
  result?: AnalysisResult;
  error?: string;
}

export const MAX_PINS = PIN_LETTERS.length;
export const MAX_COMPARE = 5;

export function freeLetter(sites: Site[]): string | null {
  const used = new Set(sites.map((s) => s.letter));
  return [...PIN_LETTERS].find((l) => !used.has(l)) ?? null;
}

/**
 * Turns stored demo analyses into pins, using the free letters in order and skipping any that are already on the map.
 * `typeId` is the business type the analysis was made for.
 */
export function sitesFromResults(existing: Site[], results: AnalysisResult[], nextKey: () => string): { added: Site[]; skipped: number } {
  const have = new Set(existing.flatMap((s) => (s.result ? [s.result.id] : [])));
  const taken = [...existing];
  const added: Site[] = [];
  let skipped = 0;
  for (const r of results) {
    if (have.has(r.id)) {
      skipped += 1;
      continue;
    }
    const letter = freeLetter(taken);
    if (!letter) {
      skipped += 1;
      continue;
    }
    const site: Site = {
      key: nextKey(),
      letter,
      lng: r.location.lng,
      lat: r.location.lat,
      radiusM: r.radiusM,
      typeId: r.businessType.id,
      status: 'ready',
      result: r,
    };
    taken.push(site);
    added.push(site);
  }
  return { added, skipped };
}

/** Sites sorted by pin letter: the order we send to the API, so "Site A, B, C" in answers follows the pins. */
export function inPinOrder(sites: Site[], ids: string[]): Site[] {
  return sites.filter((s) => s.result && ids.includes(s.result.id)).sort((a, b) => a.letter.localeCompare(b.letter));
}
