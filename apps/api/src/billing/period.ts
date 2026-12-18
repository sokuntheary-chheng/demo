export interface Period {
  start: Date;
  end: Date;
}

export const BILLING_TIME_ZONE = 'Asia/Phnom_Penh';

/** Phnom Penh is UTC+7 all year with no daylight saving. */
const OFFSET_MS = 7 * 60 * 60 * 1000;

/** Quotas count per calendar month in Asia/Phnom_Penh, so every user has the same period (D-53, supersedes D-35). */
export function periodOf(now: Date): Period {
  const local = new Date(now.getTime() + OFFSET_MS);
  const start = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), 1) - OFFSET_MS);
  const end = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth() + 1, 1) - OFFSET_MS);
  return { start, end };
}
