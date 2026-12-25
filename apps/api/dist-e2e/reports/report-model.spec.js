import { describe, expect, it } from '@jest/globals';
import { REPORT_SCHEMA_VERSION } from '@where2open/contracts';
import { sampleAnalyses } from '../testing/analysis.fixture.js';
import { reportCsv, csvCell } from './report-csv.js';
import { buildReportData, factorEvidence, LIMITATIONS } from './report-model.js';
const { a, b } = sampleAnalyses();
const catchments = [
    { radiusM: 500, residents: 9000, competitors: 4, competitorsPer10k: 4.4, magnets: 3, facilities: 40, busStops: 2, roadKm: 3.1 },
    { radiusM: 1000, residents: 36000, competitors: 15, competitorsPer10k: 4.2, magnets: 9, facilities: 120, busStops: 7, roadKm: 11.4 },
];
function build(withYours = false, description) {
    return buildReportData({
        version: 2,
        now: new Date('2026-12-16T03:00:00Z'),
        business: { name: 'Riverside Cafe', type: 'Specialty Café', ...(description ? { description } : {}) },
        run: {
            id: 'run-1',
            name: 'Riverside Cafe',
            kind: withYours ? 'evaluate' : 'search',
            createdAt: new Date('2026-12-15T10:00:00Z'),
            completedAt: new Date('2026-12-15T10:01:00Z'),
            summary: {
                radiusM: 1000,
                weights: { population: 25, target: 25, competition: 20, accessibility: 15, facilities: 15 },
                coverage: 'high',
                cells: { total: 100, water: 5, noRoad: 20, kept: 75, scored: 75, dropped: 0 },
                ...(withYours ? { existing: { analysisId: 'x', score: 61, confidence: 'high', khan: 'Daun Penh', residents: 40000, competitors: 12, competitorsPer10k: 3, strengths: [], weaknesses: [], betterAlternatives: 2, bestAlternativeScore: 80 } } : {}),
            },
            inputs: {},
        },
        districtName: 'Daun Penh',
        yourLocation: withYours ? { rank: 0, label: 'Your location', result: a, catchments } : null,
        sites: [
            { rank: 1, label: 'Site #1', result: a, catchments },
            { rank: 2, label: 'Site #2', result: b, catchments },
        ],
    });
}
describe('buildReportData', () => {
    it('freezes the run, the sites, the sources and the limits in one document', () => {
        const r = build();
        expect(r).toMatchObject({ schema: REPORT_SCHEMA_VERSION, version: 2, title: 'Riverside Cafe: report v2', generatedAt: '2026-12-16T03:00:00.000Z' });
        expect(r.run).toMatchObject({ radiusM: 1000, district: 'Daun Penh', coverage: 'high' });
        expect(r.sites.map((s) => s.rank)).toEqual([1, 2]);
        expect(r.sites[0].factors.map((f) => f.key)).toEqual(['population', 'target', 'competition', 'accessibility', 'facilities']);
        expect(r.sources.length).toBeGreaterThan(0);
        expect(r.limitations).toEqual(LIMITATIONS);
        expect(r.yourLocation).toBeNull();
        expect(r.existing).toBeNull();
    });
    it('adds the owner\'s own location and its summary for an evaluation', () => {
        const r = build(true);
        expect(r.yourLocation?.label).toBe('Your location');
        expect(r.existing).toMatchObject({ score: 61, betterAlternatives: 2, competitorsPer10k: 3 });
    });
    it('never turns a missing factor into a score of zero', () => {
        const r = build();
        for (const site of r.sites)
            for (const f of site.factors)
                if (f.status === 'missing')
                    expect(f.score).toBeNull();
    });
});
const areaView = {
    pcode: 'KHM.012.001.001',
    name: 'Tonle Basak',
    nameKm: 'ទន្លេបាសាក់',
    population: 37002,
    densityPerKm2: 7954,
    places: 488,
    placesPer10k: 131.9,
    roadKm: 25.7,
    dataCoverage: 'High',
    khan: { code: 'chamkar_mon', name: 'Chamkar Mon', source: 'COD-AB', note: 'The khan comes from the COD-AB outline.' },
    signal: null,
    signalFor: null,
    notes: ['Population is a model estimate.'],
    attribution: 'OCHA COD-AB Cambodia, via the Humanitarian Data Exchange',
    provenance: [
        { dataset: 'sangkat_boundaries', source: 'OCHA COD-AB', version: '2026-12-18', licence: 'CC BY-IGO', retrievedAt: '2026-12-18', limitations: null },
    ],
};
function buildWithArea() {
    return buildReportData({
        version: 3,
        now: new Date('2026-12-23T03:00:00Z'),
        business: { name: 'Riverside Cafe', type: 'Specialty Café' },
        run: { id: 'run-1', name: 'Riverside Cafe', kind: 'search', createdAt: new Date('2026-12-15T10:00:00Z'), completedAt: null, summary: { radiusM: 1000 }, inputs: {} },
        districtName: null,
        yourLocation: null,
        sites: [
            { rank: 1, label: 'Site #1', result: a, catchments, area: areaView },
            { rank: 2, label: 'Site #2', result: b, catchments },
        ],
    });
}
describe('the area block (D-70 P4)', () => {
    it('freezes the sangkat numbers as context and carries the sources, without touching the score', () => {
        const data = buildWithArea();
        expect(data.sites[0].area).toMatchObject({ name: 'Tonle Basak', khan: 'Chamkar Mon', population: 37002, coverage: 'High', places: 488, roadKm: 25.7 });
        expect(data.sites[1].area).toBeNull();
        expect(data.areaSources?.map((s) => s.dataset)).toEqual(['sangkat_boundaries']);
        expect(data.areaAttribution).toMatch(/COD-AB/);
        expect(data.sites[0].score).toBe(a.total);
    });
    it('writes the area to the CSV and leaves the cells empty when a site has none', () => {
        const lines = reportCsv(buildWithArea()).trim().split('\r\n');
        expect(lines[0].endsWith('sangkat,sangkat_population_model_estimate,sangkat_places_per_10k,sangkat_data_coverage')).toBe(true);
        expect(lines[1].endsWith('Tonle Basak,37002,131.9,High')).toBe(true);
        expect(lines[2].endsWith(',,,,')).toBe(true);
    });
    it('keeps reports made before the area section readable: the fields are optional', () => {
        const r = build();
        const old = { ...r, areaSources: undefined, areaAttribution: undefined, sites: r.sites.map(({ area: _area, ...site }) => site) };
        expect(reportCsv(old).trim().split('\r\n')[1].endsWith(',,,,')).toBe(true);
    });
});
describe('the description the owner wrote', () => {
    it('is frozen into the report, kept apart from open data, and written to the CSV', () => {
        const text = 'A small café for students, about 20 seats';
        const r = build(false, text);
        expect(r.business.description).toBe(text);
        const lines = reportCsv(r).replace(/^\uFEFF/, '').trim().split('\r\n');
        expect(lines[0].split(',')[29]).toBe('business_description_by_you');
        expect(lines[1]).toContain(text);
    });
    it('is left out when the owner wrote none', () => {
        const r = build();
        expect(r.business.description).toBeUndefined();
        const lines = reportCsv(r).replace(/^\uFEFF/, '').trim().split('\r\n');
        expect(lines[1].endsWith(',,,,')).toBe(true);
    });
});
describe('factorEvidence', () => {
    it('writes the number a score rests on, or says why the factor was left out', () => {
        expect(factorEvidence(1000, 'competition', 12, null)).toBe('12 mapped competitors within 1000 m.');
        expect(factorEvidence(500, 'accessibility', { roadM: 80, roadKm: 2.34, bus: 3 }, null)).toBe('Nearest major road 80 m away, 2.3 km of major road within 500 m, 3 mapped bus stops.');
        expect(factorEvidence(1000, 'population', null, 'thin-coverage')).toBe('Left out: too few places of this kind are mapped citywide.');
    });
});
describe('reportCsv', () => {
    it('writes a header and one row per site, your own location first', () => {
        const lines = reportCsv(build(true)).replace(/^\uFEFF/, '').trim().split('\r\n');
        expect(lines).toHaveLength(1 + 3);
        expect(lines[0].split(',')).toHaveLength(34);
        expect(lines[1]).toContain(',0,Your location,');
        expect(lines[2]).toContain(',1,Site #1,');
    });
    it('starts with a byte order mark so a spreadsheet reads the text as UTF-8', () => {
        expect(reportCsv(build()).charCodeAt(0)).toBe(0xfeff);
    });
    it('leaves a missing factor empty and keeps real zeros', () => {
        expect(csvCell(null)).toBe('');
        expect(csvCell(0)).toBe('0');
    });
    it('quotes cells that need it and defuses spreadsheet formulas', () => {
        expect(csvCell('a, "b"')).toBe('"a, ""b"""');
        expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
        expect(csvCell('+1 cafe')).toBe("'+1 cafe");
        expect(csvCell(-5)).toBe('-5');
    });
});
//# sourceMappingURL=report-model.spec.js.map