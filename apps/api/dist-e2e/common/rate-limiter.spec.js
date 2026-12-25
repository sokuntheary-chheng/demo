import { describe, expect, it } from '@jest/globals';
import { RateLimiter } from './rate-limiter.js';
import { parseTrustProxy } from './trust-proxy.js';
function clock(start = 1_000_000) {
    let t = start;
    return { now: () => t, advance: (ms) => void (t += ms) };
}
describe('RateLimiter', () => {
    it('allows up to the limit and blocks the next request', () => {
        const c = clock();
        const l = new RateLimiter(3, 60_000, c.now);
        expect([l.hit('a').allowed, l.hit('a').allowed, l.hit('a').allowed]).toEqual([true, true, true]);
        const blocked = l.hit('a');
        expect(blocked).toMatchObject({ allowed: false, remaining: 0, limit: 3 });
    });
    it('counts down the remaining requests', () => {
        const l = new RateLimiter(3, 60_000, clock().now);
        expect([l.hit('a').remaining, l.hit('a').remaining, l.hit('a').remaining]).toEqual([2, 1, 0]);
    });
    it('reports when to retry, rounded up to whole seconds, and never below 1', () => {
        const c = clock();
        const l = new RateLimiter(1, 60_000, c.now);
        l.hit('a');
        expect(l.hit('a').retryAfterSeconds).toBe(60);
        c.advance(59_500);
        expect(l.hit('a').retryAfterSeconds).toBe(1);
    });
    it('opens a new window after the old one ends', () => {
        const c = clock();
        const l = new RateLimiter(1, 60_000, c.now);
        l.hit('a');
        expect(l.hit('a').allowed).toBe(false);
        c.advance(60_000);
        expect(l.hit('a').allowed).toBe(true);
    });
    it('keeps clients apart', () => {
        const l = new RateLimiter(1, 60_000, clock().now);
        expect(l.hit('1.1.1.1').allowed).toBe(true);
        expect(l.hit('2.2.2.2').allowed).toBe(true);
        expect(l.hit('1.1.1.1').allowed).toBe(false);
    });
    it('does not let the key table grow without bound', () => {
        const c = clock();
        const l = new RateLimiter(1, 60_000, c.now, 100);
        for (let i = 0; i < 1000; i++)
            l.hit(`ip-${i}`);
        expect(l.size).toBeLessThanOrEqual(100);
        c.advance(61_000);
        for (let i = 0; i < 150; i++)
            l.hit(`new-${i}`);
        expect(l.size).toBeLessThanOrEqual(100);
    });
});
describe('parseTrustProxy', () => {
    it('trusts nothing by default', () => {
        for (const v of [undefined, '', 'false', '0', '  '])
            expect(parseTrustProxy(v)).toBe(false);
    });
    it('accepts hop counts, true and Express keywords', () => {
        expect(parseTrustProxy('1')).toBe(1);
        expect(parseTrustProxy('2')).toBe(2);
        expect(parseTrustProxy('true')).toBe(true);
        expect(parseTrustProxy('loopback')).toBe('loopback');
    });
});
//# sourceMappingURL=rate-limiter.spec.js.map