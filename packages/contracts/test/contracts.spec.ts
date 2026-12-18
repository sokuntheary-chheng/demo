import { describe, expect, it } from '@jest/globals';
import {
  analystQuestionSchema,
  analystRequestSchema,
  createAnalysisSchema,
  createComparisonSchema,
  createRunSchema,
  draftInputsSchema,
  updateRunSchema,
  approveUpgradeRequestSchema,
  createUpgradeRequestSchema,
  onboardingSchema,
  rejectUpgradeRequestSchema,
  registerSchema,
  usageState,
  yearlyPricing,
} from '../src/index.js';

const id = '3f2b8c1e-5d4a-4e7b-9a6c-1b2c3d4e5f60';
const id2 = '4f2b8c1e-5d4a-4e7b-9a6c-1b2c3d4e5f61';

describe('createAnalysisSchema', () => {
  it('defaults the radius to the recommended 1 km', () => {
    const parsed = createAnalysisSchema.parse({ lng: 104.9, lat: 11.55, businessTypeId: 'coffee_shop' });
    expect(parsed.radiusM).toBe(1000);
  });

  it('rejects an unsupported radius and out-of-range coordinates', () => {
    expect(createAnalysisSchema.safeParse({ lng: 104.9, lat: 11.55, radiusM: 750, businessTypeId: 'x' }).success).toBe(
      false,
    );
    expect(createAnalysisSchema.safeParse({ lng: 200, lat: 11.55, businessTypeId: 'x' }).success).toBe(false);
  });
});

describe('analyst and comparison contracts', () => {
  it('trims the question and rejects empty or over-long text', () => {
    expect(analystQuestionSchema.parse('  why?  ')).toBe('why?');
    expect(analystQuestionSchema.safeParse('   ').success).toBe(false);
    expect(analystQuestionSchema.safeParse('x'.repeat(501)).success).toBe(false);
  });

  it('requires unique ids and bounds the count', () => {
    expect(analystRequestSchema.safeParse({ analysisIds: [id, id], question: 'q' }).success).toBe(false);
    expect(analystRequestSchema.safeParse({ analysisIds: [id], question: 'q' }).success).toBe(true);
    expect(createComparisonSchema.safeParse({ analysisIds: [id] }).success).toBe(false);
    expect(createComparisonSchema.safeParse({ analysisIds: [id, id2] }).success).toBe(true);
  });
});

describe('account schemas', () => {
  const base = { fullName: ' Sok ', email: ' Sok@Example.COM ', password: 'correct horse battery', acceptTerms: true };

  it('normalizes the email and trims the name on register', () => {
    const r = registerSchema.parse(base);
    expect(r.email).toBe('sok@example.com');
    expect(r.fullName).toBe('Sok');
  });

  it('rejects short passwords and unaccepted terms', () => {
    expect(registerSchema.safeParse({ ...base, password: 'short' }).success).toBe(false);
    expect(registerSchema.safeParse({ ...base, acceptTerms: false }).success).toBe(false);
  });

  it('limits onboarding to the supported languages', () => {
    expect(onboardingSchema.safeParse({ language: 'fr', businessInterests: [] }).success).toBe(false);
    expect(onboardingSchema.safeParse({ language: 'km', businessInterests: ['specialty-cafe'] }).success).toBe(true);
  });
});

describe('billing schemas', () => {
  it('trims the message and needs a billing period for Business', () => {
    expect(createUpgradeRequestSchema.safeParse({ planCode: 'unknown' }).success).toBe(false);
    expect(createUpgradeRequestSchema.safeParse({ planCode: 'business' }).success).toBe(false);
    expect(createUpgradeRequestSchema.parse({ planCode: 'business', billingPeriod: 'yearly', message: '  more sites  ' }).message).toBe('more sites');
  });

  it('keeps a quotation to Enterprise and asks what the organisation needs', () => {
    expect(createUpgradeRequestSchema.safeParse({ type: 'enterprise_quote', planCode: 'business' }).success).toBe(false);
    expect(createUpgradeRequestSchema.safeParse({ type: 'enterprise_quote', planCode: 'enterprise' }).success).toBe(false);
    expect(createUpgradeRequestSchema.safeParse({ type: 'enterprise_quote', planCode: 'enterprise', requirements: 'Ten users' }).success).toBe(true);
    expect(createUpgradeRequestSchema.safeParse({ planCode: 'enterprise', userCount: 0 }).success).toBe(false);
  });

  it('rejects negative agreed prices and needs a note for rejection', () => {
    expect(approveUpgradeRequestSchema.safeParse({ agreedPrice: -1, currency: 'USD' }).success).toBe(false);
    expect(approveUpgradeRequestSchema.parse({ agreedPrice: 20, currency: 'USD' }).agreedPrice).toBe(20);
    expect(rejectUpgradeRequestSchema.safeParse({ note: '  ' }).success).toBe(false);
  });

  it('calculates yearly savings as monthly x 12 minus yearly', () => {
    expect(yearlyPricing(10, 96)).toEqual({ effectiveMonthly: 8, annualSavings: 24, discountPercent: 20 });
    expect(yearlyPricing(9.99, 99)).toEqual({ effectiveMonthly: 8.25, annualSavings: 20.88, discountPercent: 17.4 });
    expect(yearlyPricing(10, 120)).toBeNull();
    expect(yearlyPricing(10, 150)).toBeNull();
    expect(yearlyPricing(null, 96)).toBeNull();
    expect(yearlyPricing(0, 0)).toBeNull();
  });

  it('classifies usage as normal, high, critical or exhausted', () => {
    expect(usageState(6, 10)).toBe('normal');
    expect(usageState(7, 10)).toBe('high');
    expect(usageState(9, 10)).toBe('critical');
    expect(usageState(10, 10)).toBe('exhausted');
    expect(usageState(11, 10)).toBe('exhausted');
    expect(usageState(3, 0)).toBe('exhausted');
    expect(usageState(500, null)).toBe('normal');
  });
});

describe('draft schemas', () => {
  it('accepts partial inputs and rejects a budget with min above max', () => {
    expect(draftInputsSchema.safeParse({}).success).toBe(true);
    expect(draftInputsSchema.safeParse({ budget: { min: 5000, max: 1000, currency: 'USD' } }).success).toBe(false);
    expect(draftInputsSchema.parse({ budget: { min: 1000 } }).budget?.currency).toBe('USD');
  });

  it('limits the area to supported cities and the radius to supported values', () => {
    expect(draftInputsSchema.safeParse({ area: { city: 'siem-reap' } }).success).toBe(false);
    expect(draftInputsSchema.safeParse({ preferences: { radiusM: 777 } }).success).toBe(false);
    expect(draftInputsSchema.safeParse({ preferences: { radiusM: 1000 } }).success).toBe(true);
  });

  it('requires something to update and a name to create', () => {
    expect(updateRunSchema.safeParse({}).success).toBe(false);
    expect(updateRunSchema.safeParse({ step: 7 }).success).toBe(false);
    expect(updateRunSchema.safeParse({ step: 3 }).success).toBe(true);
    expect(createRunSchema.safeParse({ name: '  ', businessTypeId: 'specialty-cafe' }).success).toBe(true);
    expect(createRunSchema.safeParse({ businessTypeId: 'specialty-cafe' }).success).toBe(true);
    expect(createRunSchema.safeParse({ name: 'Cafe' }).success).toBe(false);
  });
});
