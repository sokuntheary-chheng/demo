import { changePasswordSchema, NOTIFICATION_GROUP_KEYS, type NotificationPreferences } from '@where2open/contracts';
import { z } from 'zod';

export const PASSWORD_MIN = 10;

/** The shared password contract plus the confirmation field, which only the form needs. */
export const passwordFormSchema = changePasswordSchema
  .extend({ confirmPassword: z.string() })
  .refine((v) => v.newPassword === v.confirmPassword, { path: ['confirmPassword'], message: 'mismatch' });

export type PasswordFormValues = z.infer<typeof passwordFormSchema>;

export interface PasswordChecks {
  length: boolean;
  different: boolean;
  matches: boolean;
}

/** Live checklist for the new password. The server stays the authority on all of it. */
export function passwordChecks(current: string, next: string, confirm: string): PasswordChecks {
  return {
    length: next.length >= PASSWORD_MIN,
    different: next.length > 0 && next !== current,
    matches: next.length > 0 && next === confirm,
  };
}

export function preferencesChanged(a: NotificationPreferences, b: NotificationPreferences): boolean {
  return NOTIFICATION_GROUP_KEYS.some((g) => a[g] !== b[g]);
}

export function profileChanged(
  saved: { fullName: string; language: string; timezone: string },
  draft: { fullName: string; language: string; timezone: string },
): boolean {
  return (
    saved.fullName.trim() !== draft.fullName.trim() || saved.language !== draft.language || saved.timezone !== draft.timezone
  );
}
