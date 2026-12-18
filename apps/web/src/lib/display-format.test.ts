import { describe, expect, it } from 'vitest';
import {
  COMMON_TIMEZONES,
  describeDevice,
  formatDate,
  formatDateTime,
  formatNumber,
  timezoneOffsetLabel,
  timezoneOptions,
} from './display-format';

const instant = '2026-12-26T18:30:00Z';

describe('formatDate and formatDateTime', () => {
  it('formats the same instant in each chosen pattern', () => {
    const base = { timezone: 'Asia/Phnom_Penh' } as const;
    expect(formatDate(instant, { ...base, dateFormat: 'dmy' })).toBe('27/12/2026');
    expect(formatDate(instant, { ...base, dateFormat: 'mdy' })).toBe('12/27/2026');
    expect(formatDate(instant, { ...base, dateFormat: 'ymd' })).toBe('2026-12-27');
  });

  it('moves the displayed day with the timezone but never changes the instant', () => {
    const phnomPenh = formatDateTime(instant, { timezone: 'Asia/Phnom_Penh', dateFormat: 'ymd' });
    const losAngeles = formatDateTime(instant, { timezone: 'America/Los_Angeles', dateFormat: 'ymd' });
    expect(phnomPenh).toBe('2026-12-27 01:30');
    expect(losAngeles).toBe('2026-12-26 10:30');
    expect(new Date(instant).toISOString()).toBe('2026-12-26T18:30:00.000Z');
  });

  it('uses a 24-hour clock', () => {
    expect(formatDateTime('2026-01-05T00:05:00Z', { timezone: 'UTC', dateFormat: 'dmy' })).toBe('05/01/2026 00:05');
  });

  it('falls back to Phnom Penh for an unknown zone and shows a dash for a bad date', () => {
    expect(formatDate(instant, { timezone: 'Mars/Olympus', dateFormat: 'ymd' })).toBe('2026-12-27');
    expect(formatDate('not a date')).toBe('–');
    expect(formatDateTime('not a date')).toBe('–');
  });
});

describe('formatNumber', () => {
  const plain = (text: string) => text.replace(/\p{Zs}/gu, ' ');

  it('changes only the separators', () => {
    expect(formatNumber(1234567.8, 'comma_dot')).toBe('1,234,567.8');
    expect(formatNumber(1234567.8, 'dot_comma')).toBe('1.234.567,8');
    expect(plain(formatNumber(1234567.8, 'space_comma'))).toBe('1 234 567,8');
  });

  it('defaults to comma and point and keeps small numbers plain', () => {
    expect(formatNumber(1234)).toBe('1,234');
    expect(formatNumber(12, 'dot_comma')).toBe('12');
    expect(formatNumber(0, 'space_comma')).toBe('0');
  });

  it('formats negatives and rounding options', () => {
    expect(formatNumber(-1500.25, 'dot_comma', { maximumFractionDigits: 1 })).toBe('-1.500,3');
  });
});

describe('timezones', () => {
  it('labels the offset', () => {
    expect(timezoneOffsetLabel('Asia/Phnom_Penh')).toBe('UTC+07:00');
    expect(timezoneOffsetLabel('UTC')).toMatch(/^UTC(\+00:00)?$/);
    expect(timezoneOffsetLabel('Mars/Olympus')).toBe('');
  });

  it('keeps a saved zone that is not in the common list, once', () => {
    expect(timezoneOptions('Asia/Phnom_Penh')).toEqual([...COMMON_TIMEZONES]);
    const options = timezoneOptions('Africa/Nairobi');
    expect(options[0]).toBe('Africa/Nairobi');
    expect(options).toHaveLength(COMMON_TIMEZONES.length + 1);
  });

  it('only lists zones the runtime accepts', () => {
    for (const zone of COMMON_TIMEZONES) expect(timezoneOffsetLabel(zone)).not.toBe('');
  });
});

describe('describeDevice', () => {
  it('reads browser and system from common user agents', () => {
    expect(
      describeDevice('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36'),
    ).toEqual({ browser: 'Chrome', os: 'Windows' });
    expect(describeDevice('Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/131 Safari/537.36 Edg/131')).toEqual({
      browser: 'Edge',
      os: 'Windows',
    });
    expect(describeDevice('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit Version/17 Safari/604')).toEqual({
      browser: 'Safari',
      os: 'iOS',
    });
    expect(describeDevice('Mozilla/5.0 (X11; Linux x86_64; rv:130.0) Gecko/20100101 Firefox/130.0')).toEqual({
      browser: 'Firefox',
      os: 'Linux',
    });
  });

  it('does not invent anything when it cannot tell', () => {
    expect(describeDevice(null)).toEqual({ browser: null, os: null });
    expect(describeDevice('mystery-client/1.0')).toEqual({ browser: null, os: null });
  });
});
