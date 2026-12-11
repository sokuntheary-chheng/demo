import { describe, expect, it } from '@jest/globals';
import { periodOf } from './period.js';

describe('periodOf', () => {
  it('spans the calendar month in UTC', () => {
    const p = periodOf(new Date('2026-12-31T23:59:59Z'));
    expect(p.start.toISOString()).toBe('2026-12-01T00:00:00.000Z');
    expect(p.end.toISOString()).toBe('2027-01-01T00:00:00.000Z');
  });

  it('starts a new period at the first instant of the month', () => {
    expect(periodOf(new Date('2027-01-01T00:00:00Z')).start.toISOString()).toBe('2027-01-01T00:00:00.000Z');
  });
});
