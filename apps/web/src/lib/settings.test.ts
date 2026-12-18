import { NOTIFICATION_GROUP_KEYS, resolveNotificationPreferences } from '@where2open/contracts';
import { describe, expect, it } from 'vitest';
import { passwordChecks, passwordFormSchema, preferencesChanged, profileChanged } from './settings';

describe('passwordFormSchema', () => {
  const valid = { currentPassword: 'old password', newPassword: 'a new long password', confirmPassword: 'a new long password' };

  it('accepts a matching, long-enough password', () => {
    expect(passwordFormSchema.safeParse(valid).success).toBe(true);
  });

  it('rejects a short new password', () => {
    const result = passwordFormSchema.safeParse({ ...valid, newPassword: 'short', confirmPassword: 'short' });
    expect(result.success).toBe(false);
  });

  it('rejects a confirmation that does not match, on the confirmation field', () => {
    const result = passwordFormSchema.safeParse({ ...valid, confirmPassword: 'something else' });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.issues.some((i) => i.path[0] === 'confirmPassword')).toBe(true);
  });

  it('needs the current password', () => {
    expect(passwordFormSchema.safeParse({ ...valid, currentPassword: '' }).success).toBe(false);
  });
});

describe('passwordChecks', () => {
  it('tracks each requirement', () => {
    expect(passwordChecks('old', '', '')).toEqual({ length: false, different: false, matches: false });
    expect(passwordChecks('old', 'short', 'short')).toEqual({ length: false, different: true, matches: true });
    expect(passwordChecks('same password', 'same password', 'same password')).toEqual({
      length: true,
      different: false,
      matches: true,
    });
    expect(passwordChecks('old', 'a long enough one', 'different')).toEqual({ length: true, different: true, matches: false });
  });
});

describe('profileChanged', () => {
  const saved = { fullName: 'Ann Lee', language: 'en', timezone: 'Asia/Phnom_Penh' };

  it('is false when nothing changed, including surrounding spaces', () => {
    expect(profileChanged(saved, { ...saved })).toBe(false);
    expect(profileChanged(saved, { ...saved, fullName: '  Ann Lee ' })).toBe(false);
  });

  it('is true when any field changed', () => {
    expect(profileChanged(saved, { ...saved, fullName: 'Ann' })).toBe(true);
    expect(profileChanged(saved, { ...saved, language: 'km' })).toBe(true);
    expect(profileChanged(saved, { ...saved, timezone: 'UTC' })).toBe(true);
  });
});

describe('preferencesChanged', () => {
  it('compares every group', () => {
    const base = resolveNotificationPreferences(undefined);
    expect(preferencesChanged(base, { ...base })).toBe(false);
    for (const group of NOTIFICATION_GROUP_KEYS) {
      expect(preferencesChanged(base, { ...base, [group]: false })).toBe(true);
    }
  });
});
