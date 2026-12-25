import { describe, expect, it } from '@jest/globals';
import { periodOf } from './period.js';
describe('periodOf', () => {
    it('spans the calendar month in Asia/Phnom_Penh', () => {
        const p = periodOf(new Date('2026-12-15T05:00:00Z'));
        expect(p.start.toISOString()).toBe('2026-11-30T17:00:00.000Z');
        expect(p.end.toISOString()).toBe('2026-12-31T17:00:00.000Z');
    });
    it('starts a new period at midnight Phnom Penh time, not midnight UTC', () => {
        expect(periodOf(new Date('2026-12-31T16:59:59Z')).start.toISOString()).toBe('2026-11-30T17:00:00.000Z');
        expect(periodOf(new Date('2026-12-31T17:00:00Z')).start.toISOString()).toBe('2026-12-31T17:00:00.000Z');
    });
    it('rolls over the year', () => {
        const p = periodOf(new Date('2027-01-01T00:00:00Z'));
        expect(p.start.toISOString()).toBe('2026-12-31T17:00:00.000Z');
        expect(p.end.toISOString()).toBe('2027-01-31T17:00:00.000Z');
    });
});
//# sourceMappingURL=period.spec.js.map