import { DEFAULT_TIMEZONE, type DateFormat, type NumberFormat } from '@where2open/contracts';

export interface DisplayPrefs {
  timezone: string;
  dateFormat: DateFormat;
  numberFormat?: NumberFormat;
}

export const DEFAULT_DISPLAY: Required<DisplayPrefs> = {
  timezone: DEFAULT_TIMEZONE,
  dateFormat: 'dmy',
  numberFormat: 'comma_dot',
};

const NUMBER_LOCALES: Record<NumberFormat, string> = { comma_dot: 'en-US', dot_comma: 'de-DE', space_comma: 'fr-FR' };

/** Display only: changes the separators, never the value. */
export function formatNumber(value: number, format: NumberFormat = 'comma_dot', options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(NUMBER_LOCALES[format], options).format(value);
}

function parts(value: string | Date, timezone: string): Record<string, string> {
  const date = typeof value === 'string' ? new Date(value) : value;
  let formatter: Intl.DateTimeFormat;
  try {
    formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
  } catch {
    return parts(date, DEFAULT_TIMEZONE);
  }
  return Object.fromEntries(formatter.formatToParts(date).map((p) => [p.type, p.value]));
}

/** Display only. The stored instant, billing dates and quota periods never move with the viewer's timezone. */
export function formatDate(value: string | Date, prefs: DisplayPrefs = DEFAULT_DISPLAY): string {
  if (Number.isNaN(new Date(value).getTime())) return '–';
  const p = parts(value, prefs.timezone);
  switch (prefs.dateFormat) {
    case 'mdy':
      return `${p.month}/${p.day}/${p.year}`;
    case 'ymd':
      return `${p.year}-${p.month}-${p.day}`;
    default:
      return `${p.day}/${p.month}/${p.year}`;
  }
}

export function formatDateTime(value: string | Date, prefs: DisplayPrefs = DEFAULT_DISPLAY): string {
  if (Number.isNaN(new Date(value).getTime())) return '–';
  const p = parts(value, prefs.timezone);
  return `${formatDate(value, prefs)} ${p.hour}:${p.minute}`;
}

/** "UTC+07:00" for a zone right now, so the picker shows what the zone means. */
export function timezoneOffsetLabel(timezone: string, at: Date = new Date()): string {
  try {
    const name = new Intl.DateTimeFormat('en', { timeZone: timezone, timeZoneName: 'longOffset' })
      .formatToParts(at)
      .find((p) => p.type === 'timeZoneName')?.value;
    return name === 'GMT' ? 'UTC' : (name ?? '').replace('GMT', 'UTC');
  } catch {
    return '';
  }
}

export const COMMON_TIMEZONES = [
  'Asia/Phnom_Penh',
  'Asia/Bangkok',
  'Asia/Ho_Chi_Minh',
  'Asia/Singapore',
  'Asia/Kuala_Lumpur',
  'Asia/Jakarta',
  'Asia/Manila',
  'Asia/Hong_Kong',
  'Asia/Shanghai',
  'Asia/Tokyo',
  'Asia/Seoul',
  'Asia/Kolkata',
  'Asia/Dubai',
  'Australia/Sydney',
  'Pacific/Auckland',
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'America/New_York',
  'America/Chicago',
  'America/Los_Angeles',
  'UTC',
] as const;

/** The curated list, plus the person's saved zone when it is not one of them. */
export function timezoneOptions(current: string): string[] {
  return (COMMON_TIMEZONES as readonly string[]).includes(current) ? [...COMMON_TIMEZONES] : [current, ...COMMON_TIMEZONES];
}

export interface DeviceInfo {
  browser: string | null;
  os: string | null;
}

/** A small, honest guess from the user-agent text. Unknown parts stay null instead of being invented. */
export function describeDevice(userAgent: string | null): DeviceInfo {
  if (!userAgent) return { browser: null, os: null };
  const ua = userAgent;
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /OPR\/|Opera/.test(ua)
      ? 'Opera'
      : /Firefox\//.test(ua)
        ? 'Firefox'
        : /Chrome\/|CriOS\//.test(ua)
          ? 'Chrome'
          : /Safari\//.test(ua)
            ? 'Safari'
            : /curl\//.test(ua)
              ? 'curl'
              : null;
  const os = /Windows/.test(ua)
    ? 'Windows'
    : /Android/.test(ua)
      ? 'Android'
      : /iPhone|iPad|iPod/.test(ua)
        ? 'iOS'
        : /Mac OS X|Macintosh/.test(ua)
          ? 'macOS'
          : /Linux/.test(ua)
            ? 'Linux'
            : null;
  return { browser, os };
}
