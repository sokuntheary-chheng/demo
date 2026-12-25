import { describe, expect, it } from '@jest/globals';
import { sampleAnalyses } from '../testing/analysis.fixture.js';
import { latin, renderReportPdf } from './report-pdf.js';
import { buildReportData } from './report-model.js';
const { a, b } = sampleAnalyses();
const catchments = [
    { radiusM: 500, residents: 9000, competitors: 4, competitorsPer10k: 4.4, magnets: 3, facilities: 40, busStops: 2, roadKm: 3.1 },
    { radiusM: 1000, residents: 36000, competitors: 15, competitorsPer10k: 4.2, magnets: 9, facilities: 120, busStops: 7, roadKm: 11.4 },
];
function report() {
    return buildReportData({
        version: 3,
        now: new Date('2026-12-16T03:00:00Z'),
        business: { name: 'Riverside Café', type: 'Specialty Café' },
        run: {
            id: 'r',
            name: 'Riverside Café',
            kind: 'evaluate',
            createdAt: new Date('2026-12-15T10:00:00Z'),
            completedAt: new Date('2026-12-15T10:01:00Z'),
            summary: {
                radiusM: 1000,
                weights: { population: 25, target: 25, competition: 20, accessibility: 15, facilities: 15 },
                coverage: 'high',
                cells: { total: 11018, water: 903, noRoad: 4375, kept: 5740, scored: 5740, dropped: 0 },
                existing: { analysisId: 'x', score: 61, confidence: 'high', khan: 'Daun Penh', residents: 40000, competitors: 12, competitorsPer10k: 3, strengths: [], weaknesses: [], betterAlternatives: 2, bestAlternativeScore: 80 },
            },
            inputs: {},
        },
        districtName: 'Daun Penh',
        yourLocation: { rank: 0, label: 'Your location', result: a, catchments },
        sites: [
            { rank: 1, label: 'Site #1', result: a, catchments },
            { rank: 2, label: 'Site #2', result: b, catchments },
        ],
    });
}
function textOf(pdf) {
    const raw = pdf.toString('latin1');
    return [...raw.matchAll(/<([0-9a-fA-F]{2,})>/g)].map((m) => Buffer.from(m[1], 'hex').toString('latin1')).join('');
}
describe('latin', () => {
    it('keeps Latin text and common punctuation, and replaces other scripts with ?', () => {
        expect(latin('Café – “Riverside” • 5')).toBe('Café – “Riverside” • 5');
        expect(latin('ហាងកាហ្វេ Cafe')).toBe('??????????? Cafe'.replace(/\?{11}/, '?'.repeat('ហាងកាហ្វេ'.length)));
        expect(latin(null)).toBe('');
    });
});
describe('renderReportPdf', () => {
    it('makes a real PDF with the cover, an overview, a page per site and the sources page', async () => {
        const pdf = await renderReportPdf(report(), { compress: false });
        expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
        expect(pdf.subarray(-6).toString()).toContain('%%EOF');
        const pages = (pdf.toString('latin1').match(/\/Type \/Page(?!s)/g) ?? []).length;
        expect(pages).toBe(1 + 1 + 3 + 1);
        const text = textOf(pdf);
        for (const expected of ['Riverside Caf', 'report v3', 'Key results', 'Score breakdown', 'Data sources, dates and limitations', 'Page 1 of 6', 'Page 6 of 6']) {
            expect(text).toContain(expected);
        }
        expect(text).toContain('Your location scores 61 out of 100');
    });
    it('is deterministic enough to compress smaller than the plain version', async () => {
        const r = report();
        const [plain, packed] = await Promise.all([renderReportPdf(r, { compress: false }), renderReportPdf(r)]);
        expect(packed.length).toBeLessThan(plain.length);
    });
    it('copes with a report that has no sites and no sources', async () => {
        const r = report();
        const empty = { ...r, yourLocation: null, existing: null, sites: [], sources: [] };
        const pdf = await renderReportPdf(empty, { compress: false });
        expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    });
});
//# sourceMappingURL=report-pdf.spec.js.map