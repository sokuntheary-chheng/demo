import { DEFAULT_RADIUS_M, isSupportedRadius, SUPPORTED_RADII_M } from '@where2open/scoring';
import { z } from 'zod';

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

export const analysisIdSchema = z.string().uuid();
