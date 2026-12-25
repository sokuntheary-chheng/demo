export class RateLimiter {
    limit;
    windowMs;
    now;
    maxKeys;
    windows = new Map();
    constructor(limit, windowMs, now = Date.now, maxKeys = 10_000) {
        this.limit = limit;
        this.windowMs = windowMs;
        this.now = now;
        this.maxKeys = maxKeys;
    }
    hit(key) {
        const t = this.now();
        let w = this.windows.get(key);
        if (!w || w.resetAt <= t) {
            this.prune(t);
            w = { count: 0, resetAt: t + this.windowMs };
            this.windows.set(key, w);
        }
        const retryAfterSeconds = Math.max(1, Math.ceil((w.resetAt - t) / 1000));
        if (w.count >= this.limit)
            return { allowed: false, limit: this.limit, remaining: 0, retryAfterSeconds };
        w.count += 1;
        return { allowed: true, limit: this.limit, remaining: this.limit - w.count, retryAfterSeconds };
    }
    get size() {
        return this.windows.size;
    }
    prune(t) {
        if (this.windows.size < this.maxKeys)
            return;
        for (const [k, w] of this.windows)
            if (w.resetAt <= t)
                this.windows.delete(k);
        while (this.windows.size >= this.maxKeys) {
            const oldest = this.windows.keys().next().value;
            if (oldest === undefined)
                break;
            this.windows.delete(oldest);
        }
    }
}
//# sourceMappingURL=rate-limiter.js.map