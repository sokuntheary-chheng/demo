export const MIN_POPULATION = 5000;
export const UNDER_RATIO = 0.5;
export const OVER_RATIO = 1.5;
export function per10k(count, population) {
    if (!population || population <= 0)
        return null;
    return (count / population) * 10_000;
}
export function cityRate(totalPlaces, totalPopulation) {
    return totalPopulation > 0 ? (totalPlaces / totalPopulation) * 10_000 : 0;
}
const WHAT_IT_IS = 'A signal to look into, not proof of unmet demand: it counts mapped places only.';
export function opportunitySignal(input) {
    const rate = per10k(input.places, input.population);
    const none = (level, note) => ({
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
    const level = ratio <= UNDER_RATIO ? 'under_represented' : ratio >= OVER_RATIO ? 'over_represented' : 'in_line';
    const note = level === 'under_represented'
        ? `Fewer mapped places than the citywide rate for this many residents. ${WHAT_IT_IS}`
        : level === 'over_represented'
            ? `More mapped places than the citywide rate for this many residents, so competition may be higher. ${WHAT_IT_IS}`
            : `Close to the citywide rate. ${WHAT_IT_IS}`;
    return { level, places: input.places, per10k: rate, cityPer10k: input.cityPer10k, expectedPlaces: expected, gap, ratio, note };
}
export function sortAreas(items, key, order) {
    const sign = order === 'asc' ? 1 : -1;
    return [...items].sort((a, b) => {
        const x = a[key];
        const y = b[key];
        const xNull = x === null || x === undefined;
        const yNull = y === null || y === undefined;
        if (xNull && yNull)
            return 0;
        if (xNull)
            return 1;
        if (yNull)
            return -1;
        if (typeof x === 'string' && typeof y === 'string')
            return sign * x.localeCompare(y);
        return sign * (x - y);
    });
}
//# sourceMappingURL=area-metrics.js.map