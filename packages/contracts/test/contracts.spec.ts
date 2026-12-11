import { describe, expect, it } from '@jest/globals';
import {
  analystQuestionSchema,
  analystRequestSchema,
  createAnalysisSchema,
  createComparisonSchema,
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
