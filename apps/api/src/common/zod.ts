import type { ZodType } from 'zod';
import { ApiError } from './api-error.js';

export function parseOrThrow<T>(schema: ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  const details = result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
  throw new ApiError(422, 'validation_failed', 'The request is not valid.', details);
}
