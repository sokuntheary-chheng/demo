import { CanActivate, ExecutionContext, Injectable, SetMetadata, UseGuards, applyDecorators } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import type { Response } from 'express';
import type { AuthedRequest } from '../identity/session.guard.js';
import { ApiError } from './api-error.js';
import { positiveInt } from './env.js';
import { RateLimiter } from './rate-limiter.js';

export type DailyBucket = 'analyses' | 'comparisons';

const KEY = 'daily-limit-bucket';
const DAY_MS = 24 * 60 * 60 * 1000;

const BUCKETS: Record<DailyBucket, { env: string; limit: number }> = {
  analyses: { env: 'DAILY_ANALYSES_PER_ACCOUNT', limit: 100 },
  comparisons: { env: 'DAILY_COMPARISONS_PER_ACCOUNT', limit: 30 },
};

/**
 * How much one account may store in a day through a route that keeps what it is given. It counts in memory, like the
 * per-IP limiter, so it covers one API instance and starts again after a restart.
 */
@Injectable()
export class DailyLimitGuard implements CanActivate {
  private readonly limiters = new Map<DailyBucket, RateLimiter>();

  constructor(
    private readonly reflector: Reflector,
    private readonly config: ConfigService,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    if (this.config.get<string>('RATE_LIMIT_ENABLED') === 'false') return true;
    const bucket = this.reflector.get<DailyBucket | undefined>(KEY, context.getHandler());
    const http = context.switchToHttp();
    const userId = http.getRequest<AuthedRequest>().auth?.user.id;
    if (!bucket) return true;
    if (!userId) throw new ApiError(401, 'unauthenticated', 'Sign in to continue.');

    const result = this.limiter(bucket).hit(userId);
    if (!result.allowed) {
      http.getResponse<Response>().setHeader('Retry-After', String(result.retryAfterSeconds));
      throw new ApiError(429, 'rate_limited', `You reached today's limit of ${result.limit} ${bucket}. Try again tomorrow.`, {
        retryAfterSeconds: result.retryAfterSeconds,
        limit: result.limit,
      });
    }
    return true;
  }

  private limiter(bucket: DailyBucket): RateLimiter {
    let limiter = this.limiters.get(bucket);
    if (!limiter) {
      const { env, limit } = BUCKETS[bucket];
      limiter = new RateLimiter(positiveInt(this.config.get<string>(env), limit), DAY_MS);
      this.limiters.set(bucket, limiter);
    }
    return limiter;
  }
}

/** Counts a route against the signed-in account. Write it above @Authenticated(), so the session is read first. */
export function DailyLimit(bucket: DailyBucket) {
  return applyDecorators(SetMetadata(KEY, bucket), UseGuards(DailyLimitGuard));
}
