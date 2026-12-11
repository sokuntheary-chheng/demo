import type { FieldError } from 'react-hook-form';
import type { Translate } from './format';

/**
 * The shared zod contracts carry English messages for the API. The web maps the zod issue type to a
 * translated message, so one schema validates both sides and the user still sees their own language.
 */
export function fieldErrorText(
  t: Translate,
  error: FieldError | undefined,
  field: 'lat' | 'lng' | 'text',
  max?: number,
): string | null {
  if (!error) return null;
  const kind = error.type;
  if (field === 'lat' && (kind === 'too_small' || kind === 'too_big')) return t('Form.latRange');
  if (field === 'lng' && (kind === 'too_small' || kind === 'too_big')) return t('Form.lngRange');
  if (kind === 'too_big') return t('Form.tooLong', { max: max ?? 0 });
  if (kind === 'too_small') return t('Form.required');
  if (kind === 'invalid_type') return t('Form.number');
  return error.message ?? t('Form.required');
}
