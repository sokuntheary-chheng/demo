import { DEFAULT_RADIUS_M, isSupportedRadius, SUPPORTED_RADII_M } from '@where2open/scoring';
import { z } from 'zod';

export const analysisIdSchema = z.string().uuid();

export const createAnalysisSchema = z.object({
  lng: z.number().finite().min(-180).max(180),
  lat: z.number().finite().min(-90).max(90),
  radiusM: z
    .number()
    .default(DEFAULT_RADIUS_M)
    .refine(isSupportedRadius, { message: `radiusM must be one of ${SUPPORTED_RADII_M.join(', ')} (metres)` }),
  businessTypeId: z.string().trim().min(1).max(100),
  weights: z.unknown().optional(),
});

export type CreateAnalysisRequest = z.infer<typeof createAnalysisSchema>;

export const ANALYST_QUESTION_MAX = 500;

export const analystQuestionSchema = z.string().trim().min(1).max(ANALYST_QUESTION_MAX);

const uniqueIds = (ids: string[]) => new Set(ids).size === ids.length;

export const analystRequestSchema = z.object({
  analysisIds: z.array(analysisIdSchema).min(1).max(4).refine(uniqueIds, 'analysisIds must be unique'),
  question: analystQuestionSchema,
});

export type AnalystRequest = z.infer<typeof analystRequestSchema>;

export const createComparisonSchema = z.object({
  analysisIds: z.array(analysisIdSchema).min(2).max(4).refine(uniqueIds, 'analysisIds must be unique'),
  name: z.string().trim().min(1).max(200).optional(),
});

export type CreateComparisonRequest = z.infer<typeof createComparisonSchema>;
