import type { DraftInputs } from '@where2open/contracts';
import { weightsFromWishes } from '@where2open/scoring';
import type { ResolvedBusinessType } from '../catalog/business-types.service.js';

/**
 * The business type with this run's own weights: the type's preset, raised by the "what matters most" ticks the owner
 * saved with the run. Without ticks the type is returned as it is, so scores stay exactly as before. The server does the
 * arithmetic (rule 9); the browser only previews it with the same function.
 */
export function typeForRun(type: ResolvedBusinessType, inputs: DraftInputs | null | undefined): ResolvedBusinessType {
  const wishes = inputs?.preferences?.wishes;
  return wishes && wishes.length > 0 ? { ...type, weights: weightsFromWishes(type.weights, wishes) } : type;
}
