import { describe, expect, it } from 'vitest';
import { rawFigure } from './figures';

describe('rawFigure', () => {
  it('returns the stored count', () => {
    expect(rawFigure('population', 5230)).toBe(5230);
    expect(rawFigure('competition', 0)).toBe(0);
  });

  it('returns the road distance for accessibility', () => {
    expect(rawFigure('accessibility', { roadM: 120, roadKm: 1.2, bus: 3 })).toBe(120);
  });

  it('keeps a missing figure missing', () => {
    expect(rawFigure('accessibility', { roadM: null, roadKm: null, bus: null })).toBeNull();
    expect(rawFigure('facilities', null)).toBeNull();
  });
});
