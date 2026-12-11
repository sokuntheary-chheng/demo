export interface Period {
  start: Date;
  end: Date;
}

/** Quotas count per calendar month in UTC, so the period is the same for every user and easy to explain. */
export function periodOf(now: Date): Period {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  return { start, end };
}
