import { CanActivate, ExecutionContext, Injectable, SetMetadata, UseGuards, applyDecorators } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';
import { ApiError } from './api-error.js';
import { RateLimiter } from './rate-limiter.js';

export type RateBucket = 'analyses' | 'ai' | 'auth' | 'feedback' | 'comparisons' | 'layers' | 'search';

const KEY = 'rate-limit-bucket';

const DEFAULTS: Record<RateBucket, number> = { analyses: 30, ai: 10, auth: 20, feedback: 5, comparisons: 10, layers: 120, search: 60 };
const ENV: Record<RateBucket, string> = {
  analyses: 'RATE_LIMIT_ANALYSES',
  ai: 'RATE_LIMIT_AI',
  auth: 'RATE_LIMIT_AUTH',
  feedback: 'RATE_LIMIT_FEEDBACK',
  comparisons: 'RATE_LIMIT_COMPARISONS',
  layers: 'RATE_LIMIT_LAYERS',
  search: 'RATE_LIMIT_SEARCH',
};

function positiveInt(value: string | undefined, fallback: number): number {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : fallback;
}

/** Per-IP limit for an expensive route. Limits are per window (RATE_LIMIT_WINDOW_SECONDS, default 60). */
@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly limiters = new Map<RateBucket, RateLimiter>();

  constructor(
    private readonly reflector: Reflector,
    private readonly config: ConfigService,
  ) {}

  /** Replaced in tests. */
  clock: () => number = Date.now;

  canActivate(context: ExecutionContext): boolean {
    if (this.config.get<string>('RATE_LIMIT_ENABLED') === 'false') return true;
    const bucket = this.reflector.get<RateBucket | undefined>(KEY, context.getHandler());
    if (!bucket) return true;

    const http = context.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();
    const result = this.limiter(bucket).hit(req.ip ?? 'unknown');

    res.setHeader('RateLimit-Limit', String(result.limit));
    res.setHeader('RateLimit-Remaining', String(result.remaining));
    res.setHeader('RateLimit-Reset', String(result.retryAfterSeconds));
    if (!result.allowed) {
      res.setHeader('Retry-After', String(result.retryAfterSeconds));
      throw new ApiError(429, 'rate_limited', `Too many requests. Try again in ${result.retryAfterSeconds} seconds.`, {
        retryAfterSeconds: result.retryAfterSeconds,
        limit: result.limit,
      });
    }
    return true;
  }

  private limiter(bucket: RateBucket): RateLimiter {
    let l = this.limiters.get(bucket);
    if (!l) {
      const limit = positiveInt(this.config.get<string>(ENV[bucket]), DEFAULTS[bucket]);
      const windowMs = positiveInt(this.config.get<string>('RATE_LIMIT_WINDOW_SECONDS'), 60) * 1000;
      l = new RateLimiter(limit, windowMs, () => this.clock());
      this.limiters.set(bucket, l);
    }
    return l;
  }
}

/** Marks a route with a rate-limit bucket and applies the guard. */
export function RateLimit(bucket: RateBucket) {
  return applyDecorators(SetMetadata(KEY, bucket), UseGuards(RateLimitGuard));
}
