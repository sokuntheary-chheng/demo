import { describe, expect, it } from 'vitest';
import { groupTypes } from './type-groups';
import type { BusinessType } from './types';

const type = (id: string, name: string, parentCategory: string | null, isTuned = true): BusinessType => ({
  id,
  name,
  parentCategory,
  competitorCategories: [],
  driverCategories: [],
  customerSegments: [],
  isTuned,
  weights: { population: 20, target: 20, competition: 20, accessibility: 20, facilities: 20 },
});

describe('groupTypes', () => {
  it('puts types under their category in a fixed order and sorts the names', () => {
    const groups = groupTypes([
      type('salon', 'Salon', 'personal_care'),
      type('restaurant', 'Restaurant', 'food', false),
      type('specialty-cafe', 'Specialty Café', 'food'),
      type('clinic', 'Clinic', 'health'),
    ]);
    expect(groups.map((g) => g.group)).toEqual(['food', 'personal_care', 'health']);
    expect(groups[0].items.map((t) => t.name)).toEqual(['Specialty Café', 'Restaurant']);
  });

  it('lists calibrated types before previews, then by name', () => {
    const [food] = groupTypes([type('b', 'Bakery', 'food', false), type('r', 'Restaurant', 'food'), type('a', 'Alpha', 'food', false)]);
    expect(food.items.map((t) => t.id)).toEqual(['r', 'a', 'b']);
  });

  it('keeps a type without a category in an "other" group at the end', () => {
    const groups = groupTypes([type('x', 'Custom', null), type('cafe', 'Café', 'food')]);
    expect(groups.map((g) => g.group)).toEqual(['food', 'other']);
  });

  it('returns nothing for an empty list', () => {
    expect(groupTypes([])).toEqual([]);
  });
});
