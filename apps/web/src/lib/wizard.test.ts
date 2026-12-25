import type { RunView } from '@where2open/contracts';
import { describe, expect, it } from 'vitest';
import { formFromRun, incompleteSteps, parseMoney, toInputs, validateStep, type WizardForm } from './wizard';

const base: WizardForm = {
  name: 'Riverside Cafe',
  customers: ['students'],
  minText: '',
  maxText: '',
  currency: 'USD',
  businessTypeId: 'specialty-cafe',
  primary: '',
  areaMode: 'city',
  districtIds: [],
  sangkats: [],
  radiusM: 1000,
  note: '',
  wishes: [],
};

describe('parseMoney', () => {
  it('treats blank as unset and rejects negatives and text', () => {
    expect(parseMoney('  ')).toBeUndefined();
    expect(parseMoney('12,500')).toBe(12500);
    expect(parseMoney('-5')).toBe('invalid');
    expect(parseMoney('abc')).toBe('invalid');
  });
});

describe('validateStep', () => {
  it('requires a name and at least one customer group', () => {
    expect(validateStep('business', { ...base, name: '  ' }).name).toBe('name_required');
    expect(validateStep('customers', { ...base, customers: [] }).customers).toBe('customers_required');
  });

  it('flags a budget with min above max or a non-number', () => {
    expect(validateStep('budget', { ...base, minText: '9000', maxText: '1000' }).max).toBe('budget_range');
    expect(validateStep('budget', { ...base, minText: 'x' }).min).toBe('budget_number');
    expect(validateStep('budget', base)).toEqual({});
  });
});

describe('toInputs', () => {
  it('leaves out an invalid budget instead of sending it', () => {
    expect(toInputs({ ...base, minText: '9000', maxText: '1000' }).budget).toBeUndefined();
    expect(toInputs({ ...base, maxText: '20000' }).budget).toEqual({ max: 20000, currency: 'USD' });
  });

  it('always names the city and trims the note', () => {
    const inputs = toInputs({ ...base, areaMode: 'khans', districtIds: ['d1', 'd2'], note: '  near a school ' });
    expect(inputs.area).toEqual({ city: 'phnom-penh', districtIds: ['d1', 'd2'] });
    expect(inputs.preferences).toEqual({ radiusM: 1000, note: 'near a school' });
  });

  it('saves the ticks only when there are some, so an untouched draft keeps the usual weights', () => {
    expect(toInputs(base).preferences).toEqual({ radiusM: 1000 });
    expect(toInputs({ ...base, wishes: ['roads', 'busy'] }).preferences).toEqual({ radiusM: 1000, wishes: ['roads', 'busy'] });
  });
});

describe('area and primary customer', () => {
  it('reads an older one-district draft and requires a district in district mode', () => {
    const run = { name: 'Cafe', businessTypeId: 'specialty-cafe', inputs: { area: { city: 'phnom-penh', districtId: 'd9' } } } as unknown as RunView;
    expect(formFromRun(run)).toMatchObject({ areaMode: 'khans', districtIds: ['d9'] });
    expect(validateStep('area', { ...base, areaMode: 'khans' }).area).toBe('khans_required');
  });

  it('drops sangkats and districts for the whole city, and a primary group that is not selected', () => {
    const inputs = toInputs({ ...base, primary: 'tourists', districtIds: ['d1'], sangkats: ['s1'] });
    expect(inputs.area).toEqual({ city: 'phnom-penh' });
    expect(inputs.primaryCustomer).toBeNull();
    expect(toInputs({ ...base, primary: 'students' }).primaryCustomer).toBe('students');
  });
});

describe('formFromRun and incompleteSteps', () => {
  it('round-trips saved inputs and lists the unanswered steps', () => {
    const run = {
      name: 'Cafe',
      inputs: { targetCustomers: ['students'], budget: { max: 5000, currency: 'KHR' }, preferences: { radiusM: 500 } },
    } as unknown as RunView;
    const form = formFromRun(run);
    expect(form).toMatchObject({ name: 'Cafe', maxText: '5000', currency: 'KHR', radiusM: 500, wishes: [] });
    const ticked = { ...run, inputs: { ...run.inputs, preferences: { wishes: ['people'] } } } as unknown as RunView;
    expect(formFromRun(ticked).wishes).toEqual(['people']);
    expect(incompleteSteps({ ...form, customers: [] })).toEqual(['customers']);
  });
});
