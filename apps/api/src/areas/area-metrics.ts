export const MIN_POPULATION = 5000;
export const UNDER_RATIO = 0.5;
export const OVER_RATIO = 1.5;

export type SignalLevel =
  | 'under_represented'
  | 'in_line'
  | 'over_represented'
  | 'insufficient_coverage'
  | 'insufficient_population'
  | 'no_reference';

export interface OpportunitySignal {
  level: SignalLevel;
  places: number;
  per10k: number | null;
  cityPer10k: number;
  expectedPlaces: number | null;
  gap: number | null;
  ratio: number | null;
  note: string;
}

export function per10k(count: number, population: number | null): number | null {
  if (!population || population <= 0) return null;
  return (count / population) * 10_000;
}

/** Pooled citywide rate: total places over total residents, so one small area cannot move the reference. */
export function cityRate(totalPlaces: number, totalPopulation: number): number {
  return totalPopulation > 0 ? (totalPlaces / totalPopulation) * 10_000 : 0;
}

export interface SignalInput {
  places: number;
  population: number | null;
  coverage: string | null;
  cityPer10k: number;
}

const WHAT_IT_IS = 'A signal to look into, not proof of unmet demand: it counts mapped places only.';

/**
 * Compares an area's mapped places per 10,000 residents with the citywide rate. It gives no verdict where OpenStreetMap
 * coverage is Low or the population is very small, because the counts there say little.
 */
export function opportunitySignal(input: SignalInput): OpportunitySignal {
  const rate = per10k(input.places, input.population);
  const none = (level: SignalLevel, note: string): OpportunitySignal => ({
    level,
    places: input.places,
    per10k: rate,
    cityPer10k: input.cityPer10k,
    expectedPlaces: null,
    gap: null,
    ratio: null,
    note,
  });

  if (input.coverage === 'Low') {
    return none('insufficient_coverage', 'OpenStreetMap coverage is Low here, so a low count may only mean the area is poorly mapped. No verdict.');
  }
  if (!input.population || input.population < MIN_POPULATION) {
    return none('insufficient_population', `Fewer than ${MIN_POPULATION.toLocaleString('en-US')} residents, too few for a stable comparison. No verdict.`);
  }
  if (input.cityPer10k <= 0) {
    return none('no_reference', 'No place of this kind is mapped anywhere in the city, so there is nothing to compare with.');
  }

  const expected = (input.population * input.cityPer10k) / 10_000;
  const ratio = input.places / expected;
  const gap = expected - input.places;
  const level: SignalLevel = ratio <= UNDER_RATIO ? 'under_represented' : ratio >= OVER_RATIO ? 'over_represented' : 'in_line';
  const note =
    level === 'under_represented'
      ? `Fewer mapped places than the citywide rate for this many residents. ${WHAT_IT_IS}`
      : level === 'over_represented'
        ? `More mapped places than the citywide rate for this many residents, so competition may be higher. ${WHAT_IT_IS}`
        : `Close to the citywide rate. ${WHAT_IT_IS}`;
  return { level, places: input.places, per10k: rate, cityPer10k: input.cityPer10k, expectedPlaces: expected, gap, ratio, note };
}

export type SortOrder = 'asc' | 'desc';

/** Sorts a copy by one key. Missing values go last whichever way the sort runs. */
export function sortAreas<T>(items: readonly T[], key: keyof T, order: SortOrder): T[] {
  const sign = order === 'asc' ? 1 : -1;
  return [...items].sort((a, b) => {
    const x = a[key] as unknown;
    const y = b[key] as unknown;
    const xNull = x === null || x === undefined;
    const yNull = y === null || y === undefined;
    if (xNull && yNull) return 0;
    if (xNull) return 1;
    if (yNull) return -1;
    if (typeof x === 'string' && typeof y === 'string') return sign * x.localeCompare(y);
    return sign * ((x as number) - (y as number));
  });
}
