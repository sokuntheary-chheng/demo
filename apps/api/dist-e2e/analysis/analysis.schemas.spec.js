import { describe, expect, it } from '@jest/globals';
import { SUPPORTED_RADII_M } from '@where2open/scoring';
import { createAnalysisSchema } from './analysis.schemas.js';
const base = { lng: 104.9255, lat: 11.5528, businessTypeId: 'specialty-cafe' };
describe('createAnalysisSchema radius validation', () => {
    it.each([...SUPPORTED_RADII_M])('accepts %i m', (radiusM) => {
        expect(createAnalysisSchema.safeParse({ ...base, radiusM }).success).toBe(true);
    });
    it('defaults to 1 km when no radius is sent', () => {
        expect(createAnalysisSchema.parse(base).radiusM).toBe(1000);
    });
    it.each([0, 25, 99, 750, 2500, 4000, 15000, -500])('rejects %i m', (radiusM) => {
        const r = createAnalysisSchema.safeParse({ ...base, radiusM });
        expect(r.success).toBe(false);
        if (!r.success)
            expect(r.error.issues[0].message).toBe('radiusM must be one of 50, 100, 300, 500, 1000, 1500, 2000, 3000, 5000, 10000 (metres)');
    });
    it('rejects radii that are not numbers', () => {
        for (const radiusM of ['1000', null, true, [1000]]) {
            expect(createAnalysisSchema.safeParse({ ...base, radiusM }).success).toBe(false);
        }
    });
});
//# sourceMappingURL=analysis.schemas.spec.js.map