import type { PopulationCell } from './population.repository.js';
import type { Point } from './datasets.js';

/**
 * Deterministic, resident-weighted sample of cell centres: each returned point stands for the same number
 * of people, so percentiles describe where people live, not empty land. Same algorithm as 0proto.
 * `cells` must be ordered by latitude then longitude.
 */
export function sampleResidentWeighted(cells: PopulationCell[], want: number): Point[] {
  const total = cells.reduce((a, c) => a + c.residents, 0);
  if (!cells.length || want <= 0 || total <= 0) return [];
  const out: Point[] = [];
  const step = total / want;
  let next = step / 2;
  let acc = 0;
  for (let i = 0; i < cells.length && out.length < want; i++) {
    acc += cells[i].residents;
    while (acc >= next && out.length < want) {
      out.push({ lng: cells[i].lng, lat: cells[i].lat });
      next += step;
    }
  }
  return out;
}
