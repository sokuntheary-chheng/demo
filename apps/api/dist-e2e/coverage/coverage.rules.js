export const THRESHOLDS = {
    places: 30,
    roadsKm: 5,
    population: 5000,
    competitors: 5,
    staleDays: 365,
};
function level3(count, enough) {
    return count <= 0 ? 'missing' : count < enough ? 'thin' : 'ok';
}
export function classify(counts, meta, now) {
    const entries = [
        ['places', level3(counts.places, THRESHOLDS.places), counts.places, 'places'],
        ['roads', level3(counts.roadsKm, THRESHOLDS.roadsKm), Math.round(counts.roadsKm * 10) / 10, 'km'],
        ['population', level3(counts.population, THRESHOLDS.population), Math.round(counts.population), 'people'],
        ['water', counts.waterBodies === null ? 'missing' : 'ok', counts.waterBodies ?? 0, 'bodies'],
    ];
    if (counts.competitors !== null) {
        entries.push(['competitors', level3(counts.competitors, THRESHOLDS.competitors), counts.competitors, 'places']);
    }
    const datasets = entries.map(([key, status, count, unit]) => ({
        key,
        status,
        count,
        unit,
        retrievedAt: meta[key]?.retrievedAt?.toISOString() ?? null,
        licence: meta[key]?.licence ?? null,
    }));
    const stale = datasets.some((d) => {
        const at = meta[d.key]?.retrievedAt;
        return at ? (now.getTime() - at.getTime()) / 86_400_000 > THRESHOLDS.staleDays : false;
    });
    const missing = datasets.filter((d) => d.status === 'missing').map((d) => d.key);
    const essentialMissing = datasets.some((d) => d.status === 'missing' && ['places', 'roads', 'population'].includes(d.key));
    const thin = datasets.filter((d) => d.status === 'thin').length;
    let level;
    if (essentialMissing || thin >= 2)
        level = 'low';
    else if (missing.length > 0 || thin > 0 || stale)
        level = 'medium';
    else
        level = 'high';
    return { level, datasets, missing, notes: [...(stale ? ['stale'] : []), 'major_roads_only'] };
}
//# sourceMappingURL=coverage.rules.js.map