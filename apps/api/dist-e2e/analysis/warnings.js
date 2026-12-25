import { radiusNote } from '@where2open/scoring';
const LABEL = {
    population: 'Population',
    target: 'Target customers',
    competition: 'Competition',
    accessibility: 'Accessibility',
    facilities: 'Commercial facilities',
};
export function buildWarnings(result) {
    const warnings = [];
    for (const f of result.factors) {
        const label = LABEL[f.key];
        const reason = f.missingReason;
        if (reason) {
            const why = {
                'no-data': 'the required data is not loaded',
                'no-types-configured': 'this business type has no place types defined for it',
                'thin-coverage': `only ${reason.citywideTotal ?? 'a few'} places of the relevant kinds are mapped citywide in OpenStreetMap`,
                'no-variation': 'the city data has too little variation to scale it',
                'no-reference': 'no city reference could be computed',
            };
            warnings.push({
                code: `factor_missing_${f.key}`,
                factor: f.key,
                message: `${label} was left out of the score: ${why[reason.code]}. The remaining weights were re-normalized.`,
            });
        }
        if (f.flags.includes('none-mapped')) {
            warnings.push({
                code: 'competition_none_mapped',
                factor: f.key,
                message: 'No competitors are mapped nearby. That can mean untapped demand or no demand, so it is scored low on purpose.',
            });
        }
        if (f.flags.includes('crowded')) {
            warnings.push({
                code: 'competition_crowded',
                factor: f.key,
                message: 'The competitor count is well above the city busy level, so the area looks crowded.',
            });
        }
    }
    if (result.thinCoverage.includes('competitors')) {
        warnings.push({ code: 'thin_competitor_coverage', message: 'OpenStreetMap maps few competitors citywide, so competition may be undercounted.' });
    }
    if (result.thinCoverage.includes('customerMagnets')) {
        warnings.push({ code: 'thin_customer_magnet_coverage', message: 'OpenStreetMap maps few customer-magnet places citywide, so target customers may be undercounted.' });
    }
    if (result.confidenceReason === 'custom-generic-model') {
        warnings.push({ code: 'generic_model', message: 'This business type uses a generic model, not one tuned for it.' });
    }
    const radius = radiusNote(result.radius);
    if (radius)
        warnings.push({ code: radius.code, message: radius.message });
    warnings.push({
        code: 'population_is_estimate',
        factor: 'population',
        message: 'Population is a WorldPop 2020 model estimate of residents, not a live count or foot traffic.',
    });
    warnings.push({
        code: 'osm_coverage_uneven',
        message: 'OpenStreetMap coverage is uneven: a mapped place is not proof it is open, and a missing place is not proof nothing is there.',
    });
    return warnings;
}
//# sourceMappingURL=warnings.js.map