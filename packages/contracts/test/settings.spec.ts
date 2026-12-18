import { describe, expect, it } from '@jest/globals';
import {
  NOTIFICATION_GROUPS,
  NOTIFICATION_GROUP_KEYS,
  NOTIFICATION_TYPES,
  changePasswordSchema,
  deleteAccountSchema,
  emailChangeSchema,
  isNotificationEnabled,
  isValidTimezone,
  notificationGroupOf,
  notificationPreferencesSchema,
  resolveNotificationPreferences,
  updatePreferencesSchema,
  updateProfileSchema,
} from '../src/index.js';

describe('profile validation', () => {
  it('trims the name and requires it', () => {
    expect(updateProfileSchema.parse({ fullName: '  Ann  ' }).fullName).toBe('Ann');
    expect(updateProfileSchema.safeParse({ fullName: '   ' }).success).toBe(false);
    expect(updateProfileSchema.safeParse({ fullName: 'x'.repeat(151) }).success).toBe(false);
    expect(updateProfileSchema.safeParse({ fullName: 'x'.repeat(150) }).success).toBe(true);
  });

  it('accepts only supported languages', () => {
    expect(updateProfileSchema.safeParse({ fullName: 'Ann', language: 'km' }).success).toBe(true);
    expect(updateProfileSchema.safeParse({ fullName: 'Ann', language: 'fr' }).success).toBe(false);
  });

  it('accepts real IANA zones including aliases and rejects the rest', () => {
    expect(isValidTimezone('Asia/Phnom_Penh')).toBe(true);
    expect(isValidTimezone('UTC')).toBe(true);
    expect(isValidTimezone('Mars/Olympus')).toBe(false);
    expect(isValidTimezone('')).toBe(false);
    expect(updateProfileSchema.safeParse({ fullName: 'Ann', timezone: 'Europe/Paris' }).success).toBe(true);
    expect(updateProfileSchema.safeParse({ fullName: 'Ann', timezone: 'nowhere' }).success).toBe(false);
  });
});

describe('preference validation', () => {
  it('needs at least one valid field', () => {
    expect(updatePreferencesSchema.safeParse({}).success).toBe(false);
    expect(updatePreferencesSchema.safeParse({ dateFormat: 'ymd' }).success).toBe(true);
    expect(updatePreferencesSchema.safeParse({ timezone: 'Asia/Tokyo' }).success).toBe(true);
    expect(updatePreferencesSchema.safeParse({ dateFormat: 'yyyy' }).success).toBe(false);
  });

  it('validates number format and theme', () => {
    expect(updatePreferencesSchema.safeParse({ numberFormat: 'dot_comma' }).success).toBe(true);
    expect(updatePreferencesSchema.safeParse({ numberFormat: '1.234,5' }).success).toBe(false);
    for (const theme of ['system', 'light', 'dark']) expect(updatePreferencesSchema.safeParse({ theme }).success).toBe(true);
    expect(updatePreferencesSchema.safeParse({ theme: 'sepia' }).success).toBe(false);
  });
});

describe('password and email change validation', () => {
  it('requires at least 10 characters for the new password', () => {
    expect(changePasswordSchema.safeParse({ currentPassword: 'x', newPassword: '123456789' }).success).toBe(false);
    expect(changePasswordSchema.safeParse({ currentPassword: 'x', newPassword: '1234567890' }).success).toBe(true);
    expect(changePasswordSchema.safeParse({ currentPassword: '', newPassword: '1234567890' }).success).toBe(false);
  });

  it('normalises the new email and requires the current password', () => {
    expect(emailChangeSchema.parse({ newEmail: ' New@Example.COM ', password: 'x' }).newEmail).toBe('new@example.com');
    expect(emailChangeSchema.safeParse({ newEmail: 'not-an-email', password: 'x' }).success).toBe(false);
    expect(emailChangeSchema.safeParse({ newEmail: 'a@b.co', password: '' }).success).toBe(false);
  });
});

describe('account deletion rules', () => {
  it('needs the password and the exact word DELETE', () => {
    expect(deleteAccountSchema.safeParse({ password: 'x', confirm: 'DELETE' }).success).toBe(true);
    expect(deleteAccountSchema.safeParse({ password: 'x', confirm: 'delete' }).success).toBe(false);
    expect(deleteAccountSchema.safeParse({ password: 'x' }).success).toBe(false);
    expect(deleteAccountSchema.safeParse({ password: '', confirm: 'DELETE' }).success).toBe(false);
  });
});

describe('notification preference rules', () => {
  it('turns every optional group on by default and tolerates junk', () => {
    for (const stored of [undefined, null, {}, 'x', 5, { inApp: null }, { inApp: 'x' }]) {
      const prefs = resolveNotificationPreferences(stored);
      expect(Object.keys(prefs).sort()).toEqual([...NOTIFICATION_GROUP_KEYS].sort());
      expect(Object.values(prefs).every(Boolean)).toBe(true);
    }
  });

  it('honours a stored false and ignores non-boolean values', () => {
    const prefs = resolveNotificationPreferences({ inApp: { run_done: false, run_failed: 'no', nope: false } });
    expect(prefs.run_done).toBe(false);
    expect(prefs.run_failed).toBe(true);
  });

  it('lists each notification type in at most one group', () => {
    const seen = new Map<string, string>();
    for (const group of NOTIFICATION_GROUP_KEYS) {
      for (const type of NOTIFICATION_GROUPS[group]) {
        expect(seen.get(type)).toBeUndefined();
        seen.set(type, group);
      }
    }
  });

  it('keeps account-access notices mandatory', () => {
    const off = resolveNotificationPreferences({ inApp: Object.fromEntries(NOTIFICATION_GROUP_KEYS.map((g) => [g, false])) });
    expect(notificationGroupOf('sub_suspended')).toBeNull();
    expect(isNotificationEnabled(off, 'sub_suspended')).toBe(true);
    expect(isNotificationEnabled(off, 'run_done')).toBe(false);
  });

  it('every known type is either in a group or deliberately mandatory', () => {
    const mandatory = NOTIFICATION_TYPES.filter((t) => notificationGroupOf(t) === null);
    expect(mandatory.sort()).toEqual(['quota_80', 'sub_suspended']);
  });

  it('the save schema needs every group as a boolean and rejects unknown keys', () => {
    const all = Object.fromEntries(NOTIFICATION_GROUP_KEYS.map((g) => [g, true]));
    expect(notificationPreferencesSchema.safeParse(all).success).toBe(true);
    expect(notificationPreferencesSchema.safeParse({ ...all, extra: true }).success).toBe(false);
    expect(notificationPreferencesSchema.safeParse({ ...all, run_done: 1 }).success).toBe(false);
    const { run_done: _gone, ...missing } = all;
    expect(notificationPreferencesSchema.safeParse(missing).success).toBe(false);
  });
});
