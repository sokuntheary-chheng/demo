/** The same cut-offs the server uses for strengths and weak points: 65 and above, and below 45. */
export const STRONG_FROM = 65;
export const WEAK_BELOW = 45;

export function factorLists(scores: Partial<Record<string, number | null>>): {
  strengths: string[];
  weaknesses: string[];
} {
  const entries = Object.entries(scores);
  return {
    strengths: entries.filter(([, v]) => typeof v === 'number' && v >= STRONG_FROM).map(([k]) => k),
    weaknesses: entries.filter(([, v]) => typeof v === 'number' && v < WEAK_BELOW).map(([k]) => k),
  };
}
