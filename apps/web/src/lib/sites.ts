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
export const MAX_COMPARE = 4;

export function freeLetter(sites: Site[]): string | null {
  const used = new Set(sites.map((s) => s.letter));
  return [...PIN_LETTERS].find((l) => !used.has(l)) ?? null;
}

/** Sites sorted by pin letter: the order we send to the API, so "Site A, B, C" in answers follows the pins. */
export function inPinOrder(sites: Site[], ids: string[]): Site[] {
  return sites.filter((s) => s.result && ids.includes(s.result.id)).sort((a, b) => a.letter.localeCompare(b.letter));
}
