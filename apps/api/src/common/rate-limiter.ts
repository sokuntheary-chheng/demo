export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  /** Seconds until the window resets (always at least 1 when the request is blocked). */
  retryAfterSeconds: number;
}

interface Window {
  count: number;
  resetAt: number;
}

/**
 * Fixed-window counter per key (here: per client IP). In memory, so it protects one API instance; behind several
 * instances each keeps its own count. Old windows are pruned so the map cannot grow without bound.
 */
export class RateLimiter {
  private readonly windows = new Map<string, Window>();

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
    private readonly now: () => number = Date.now,
    private readonly maxKeys = 10_000,
  ) {}

  hit(key: string): RateLimitResult {
    const t = this.now();
    let w = this.windows.get(key);
    if (!w || w.resetAt <= t) {
      this.prune(t);
      w = { count: 0, resetAt: t + this.windowMs };
      this.windows.set(key, w);
    }
    const retryAfterSeconds = Math.max(1, Math.ceil((w.resetAt - t) / 1000));
    if (w.count >= this.limit) return { allowed: false, limit: this.limit, remaining: 0, retryAfterSeconds };
    w.count += 1;
    return { allowed: true, limit: this.limit, remaining: this.limit - w.count, retryAfterSeconds };
  }

  get size(): number {
    return this.windows.size;
  }

  private prune(t: number) {
    if (this.windows.size < this.maxKeys) return;
    for (const [k, w] of this.windows) if (w.resetAt <= t) this.windows.delete(k);
    while (this.windows.size >= this.maxKeys) {
      const oldest = this.windows.keys().next().value as string | undefined;
      if (oldest === undefined) break;
      this.windows.delete(oldest);
    }
  }
}
