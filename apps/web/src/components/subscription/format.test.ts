import { describe, expect, it } from 'vitest';
import { daysLeft, formatDate, formatMoney } from './format';

describe('subscription formatting', () => {
  it('formats money in the plan currency', () => {
    expect(formatMoney(96, 'USD', 'en')).toBe('$96.00');
    expect(formatMoney(8.25, 'USD', 'en')).toBe('$8.25');
    expect(formatMoney(5, null, 'en')).toBe('5');
  });

  it('shows dates in Phnom Penh time, not UTC', () => {
    expect(formatDate('2026-12-31T17:00:00Z', 'en')).toBe('Jan 1, 2027');
    expect(formatDate('2026-12-31T16:59:00Z', 'en')).toBe('Dec 31, 2026');
    expect(formatDate(null, 'en')).toBe('–');
  });

  it('counts whole days left and never goes negative', () => {
    const now = Date.parse('2026-12-01T00:00:00Z');
    expect(daysLeft('2026-12-11T00:00:00Z', now)).toBe(10);
    expect(daysLeft('2026-12-01T06:00:00Z', now)).toBe(1);
    expect(daysLeft('2026-11-01T00:00:00Z', now)).toBe(0);
    expect(daysLeft(null, now)).toBeNull();
  });
});
