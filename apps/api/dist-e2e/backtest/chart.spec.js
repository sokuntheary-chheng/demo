import { describe, expect, it } from '@jest/globals';
import { backtestSvg } from './chart.js';
const data = {
    date: '2026-12-10',
    cellM: 250,
    radiusM: 1000,
    topPercent: 30,
    primary: { label: 'all', share: 0.62, cafes: 600, cells: 6000, baselineLow: 0.25, baselineHigh: 0.36 },
    inhabited: { label: 'inhabited', share: 0.55, cafes: 580, cells: 3000, baselineLow: 0.26, baselineHigh: 0.35 },
    populationAlone: 0.58,
    strict: { top: 0.1, score: 0.31, populationAlone: 0.27 },
    bestSingle: { name: 'facilities', share: 0.6 },
    khanCount: 14,
    core: { cells: 5500, cafes: 600, full: 0.7, population: 0.6, facilities: 0.72, baselineLow: 0.27, baselineHigh: 0.33 },
    khans: [
        { khan: 'Boeng Keng Kang', cafes: 120, share: 0.9 },
        { khan: 'Sen <Sok> & Co', cafes: 12, share: 0.1 },
    ],
};
describe('backtestSvg', () => {
    const svg = backtestSvg(data);
    it('is a single svg with the headline numbers, the random baseline and the per-khan rows', () => {
        expect(svg.startsWith('<svg')).toBe(true);
        expect(svg.trim().endsWith('</svg>')).toBe(true);
        for (const text of ['62%', '55%', '58%', '30%', 'Boeng Keng Kang', '90%', '(120 cafés)', '25% to 36%'])
            expect(svg).toContain(text);
        expect(svg).toContain('Stricter test, top 10% of cells: our score 31%, population alone 27%, random 10%.');
        expect(svg).toContain('The best single factor (facilities) alone captures 60%');
        expect(svg).toContain('all 14 are in the report');
        expect(svg).toContain('Dense core only (5,500 cells with above-median population, 600 cafés): full score 70%, population alone 60%, facilities alone 72%; random 30% (27% to 33%).');
    });
    it('states the method and the limits on the image', () => {
        expect(svg).toContain('Competition is left out because it counts cafés');
        expect(svg).toContain('Cafés existing is not cafés succeeding');
    });
    it('escapes text from data', () => {
        expect(svg).toContain('Sen &lt;Sok&gt; &amp; Co');
        expect(svg).not.toContain('<Sok>');
    });
});
//# sourceMappingURL=chart.spec.js.map