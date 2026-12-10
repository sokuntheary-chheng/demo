import { z } from 'zod';

export const createAnalysisSchema = z.object({
  lng: z.number().finite().min(-180).max(180),
  lat: z.number().finite().min(-90).max(90),
  radiusM: z.union([z.literal(500), z.literal(1000), z.literal(2000)]).default(1000),
  businessTypeId: z.string().trim().min(1).max(100),
  weights: z.unknown().optional(),
});

export type CreateAnalysisRequest = z.infer<typeof createAnalysisSchema>;

export const analysisIdSchema = z.string().uuid();
