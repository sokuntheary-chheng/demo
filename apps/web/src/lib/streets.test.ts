import { describe, expect, it } from 'vitest';
import { STREETS_MIN_ZOOM, streetStyle, streetsVisible } from './streets';

describe('street layer rules', () => {
  it('draws streets only when zoomed in far enough, so the map stays light', () => {
    expect(STREETS_MIN_ZOOM).toBe(15);
    expect(streetsVisible(14)).toBe(false);
    expect(streetsVisible(15)).toBe(true);
    expect(streetsVisible(18)).toBe(true);
  });

  it('styles each street class, with service roads thinner and pedestrian streets dashed', () => {
    expect(streetStyle('residential').weight).toBeGreaterThan(streetStyle('service').weight);
    expect(streetStyle('pedestrian').dashArray).toBeTruthy();
    expect(streetStyle('living_street').color).toBe(streetStyle('pedestrian').color);
  });

  it('never fails on a class it does not know', () => {
    expect(streetStyle('something_new')).toEqual(streetStyle(undefined));
  });
});
