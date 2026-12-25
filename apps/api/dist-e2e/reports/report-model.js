import { REPORT_SCHEMA_VERSION, } from '@where2open/contracts';
import { FACTOR_KEYS } from '@where2open/scoring';
import { factorLists } from '../runs/existing.js';
export const LIMITATIONS = [
    'The score measures location suitability from open data. It is not a forecast of sales, profit or success, and it does not know rent, lease terms or how the business will be run.',
    'OpenStreetMap coverage is uneven: a mapped place is not proof that it is open, and a missing place is not proof that nothing is there.',
    'Population is a modelled WorldPop estimate of residents, not a live count and not foot traffic. Age, income and other demographics are not in the data.',
    'Only major roads are mapped, so local streets are not counted when judging access.',
    'The factor weights are presets for the business type. They are heuristics and have not been validated against real sales.',
    'Candidate sites are squares of a regular grid. Squares whose centre is on water, or with no major road within 300 m, were dropped. The water layer is not a flood-risk measure.',
];
const CONFIDENCE_TEXT = {
    'all-open-data': 'All five factors come from open data.',
    'thin-osm': 'All five factors are present, but OpenStreetMap is thin for some place types.',
    'one-factor-missing': 'One factor had no usable data and was left out.',
    'many-factors-missing': 'Several factors had no usable data, so this rests on partial evidence.',
    'custom-generic-model': 'This business type uses a generic model.',
};
const MISSING_TEXT = {
    'no-data': 'the required data is not loaded',
    'no-types-configured': 'this business type has no place types defined for it',
    'thin-coverage': 'too few places of this kind are mapped citywide',
    'no-variation': 'the city data has too little variation to scale it',
    'no-reference': 'no city reference could be computed',
};
const COMPETITOR_LIMIT = 5;
const n = (value) => Math.round(value).toLocaleString('en-US');
export function factorEvidence(radiusM, key, raw, missingCode) {
    if (raw === null || raw === undefined)
        return `Left out: ${MISSING_TEXT[missingCode ?? ''] ?? 'there is no usable data'}.`;
    switch (key) {
        case 'population':
            return `About ${n(raw)} residents within ${radiusM} m (WorldPop 2020 estimate).`;
        case 'target':
            return `${n(raw)} customer-magnet places within ${radiusM} m.`;
        case 'competition':
            return `${n(raw)} mapped competitors within ${radiusM} m.`;
        case 'facilities':
            return `${n(raw)} mapped commercial places within ${radiusM} m.`;
        case 'accessibility': {
            const a = raw;
            const parts = [a.roadM === null ? 'No mapped major road within 500 m' : `Nearest major road ${n(a.roadM)} m away`];
            if (a.roadKm !== null)
                parts.push(`${a.roadKm.toFixed(1)} km of major road within ${radiusM} m`);
            if (a.bus !== null)
                parts.push(`${a.bus} mapped bus stops`);
            return `${parts.join(', ')}.`;
        }
    }
}
function places(list) {
    return list.slice(0, COMPETITOR_LIMIT).map((p) => ({ name: p.name, distanceM: Math.round(p.distanceM) }));
}
export function toReportArea(view) {
    return {
        name: view.name,
        nameKm: view.nameKm,
        khan: view.khan.name,
        khanNote: view.khan.note,
        population: view.population,
        densityPerKm2: view.densityPerKm2,
        places: view.places,
        placesPer10k: view.placesPer10k,
        roadKm: view.roadKm,
        coverage: view.dataCoverage,
        signal: view.signal ? view.signal.note : null,
        notes: view.notes,
    };
}
export function toReportSite({ rank, label, result, catchments, area }) {
    const factors = FACTOR_KEYS.map((key) => {
        const f = result.factors[key];
        return {
            key,
            score: f.status === 'missing' ? null : f.score,
            weight: f.weight,
            effectiveWeight: f.effectiveWeight,
            status: f.status,
            evidence: factorEvidence(result.radiusM, key, f.status === 'missing' ? null : f.raw, f.missingReason?.code ?? null),
        };
    });
    const lists = factorLists(Object.fromEntries(FACTOR_KEYS.map((k) => [k, result.factors[k].score])));
    return {
        rank,
        label,
        khan: result.khan?.name ?? null,
        lng: result.location.lng,
        lat: result.location.lat,
        score: result.total,
        confidence: result.confidence,
        confidenceReason: CONFIDENCE_TEXT[result.confidenceReason] ?? '',
        factors,
        strengths: lists.strengths,
        weaknesses: lists.weaknesses,
        competitors: places(result.context.competitors),
        magnets: places(result.context.customerMagnets),
        catchments,
        warnings: result.warnings.map((w) => ({ code: w.code, message: w.message })),
        area: area ? toReportArea(area) : null,
    };
}
export function buildReportData(input) {
    const { run, now } = input;
    const summary = run.summary;
    const first = input.yourLocation?.result ?? input.sites[0]?.result;
    const sources = (first?.provenance ?? []).map((p) => ({
        dataset: p.dataset,
        source: p.source,
        version: p.version,
        licence: p.licence,
        retrievedAt: p.retrievedAt,
        limitations: p.limitations,
    }));
    const existing = summary.existing;
    const withArea = [input.yourLocation, ...input.sites].find((s) => s?.area)?.area ?? null;
    return {
        schema: REPORT_SCHEMA_VERSION,
        generatedAt: now.toISOString(),
        version: input.version,
        title: `${run.name}: report v${input.version}`,
        business: input.business,
        run: {
            id: run.id,
            name: run.name,
            kind: run.kind,
            radiusM: summary.radiusM ?? run.inputs.preferences?.radiusM ?? null,
            district: input.districtName,
            city: 'Phnom Penh',
            createdAt: run.createdAt.toISOString(),
            completedAt: run.completedAt?.toISOString() ?? null,
            weights: summary.weights ?? null,
            coverage: (summary.coverage ?? null),
            cells: summary.cells ?? null,
        },
        yourLocation: input.yourLocation ? toReportSite(input.yourLocation) : null,
        existing: existing
            ? {
                score: existing.score,
                confidence: existing.confidence,
                khan: existing.khan,
                residents: existing.residents,
                competitors: existing.competitors,
                competitorsPer10k: existing.competitorsPer10k,
                betterAlternatives: existing.betterAlternatives,
                bestAlternativeScore: existing.bestAlternativeScore,
            }
            : null,
        sites: input.sites.map(toReportSite),
        sources,
        areaSources: withArea ? withArea.provenance.map((p) => ({ ...p })) : [],
        areaAttribution: withArea?.attribution ?? null,
        limitations: LIMITATIONS,
    };
}
//# sourceMappingURL=report-model.js.map