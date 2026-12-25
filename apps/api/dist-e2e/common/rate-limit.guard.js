var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { Injectable, SetMetadata, UseGuards, applyDecorators } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { ApiError } from './api-error.js';
import { RateLimiter } from './rate-limiter.js';
const KEY = 'rate-limit-bucket';
const DEFAULTS = { analyses: 30, ai: 10, auth: 20, feedback: 5 };
const ENV = {
    analyses: 'RATE_LIMIT_ANALYSES',
    ai: 'RATE_LIMIT_AI',
    auth: 'RATE_LIMIT_AUTH',
    feedback: 'RATE_LIMIT_FEEDBACK',
};
function positiveInt(value, fallback) {
    const n = Number(value);
    return Number.isInteger(n) && n > 0 ? n : fallback;
}
let RateLimitGuard = class RateLimitGuard {
    reflector;
    config;
    limiters = new Map();
    constructor(reflector, config) {
        this.reflector = reflector;
        this.config = config;
    }
    clock = Date.now;
    canActivate(context) {
        if (this.config.get('RATE_LIMIT_ENABLED') === 'false')
            return true;
        const bucket = this.reflector.get(KEY, context.getHandler());
        if (!bucket)
            return true;
        const http = context.switchToHttp();
        const req = http.getRequest();
        const res = http.getResponse();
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
    limiter(bucket) {
        let l = this.limiters.get(bucket);
        if (!l) {
            const limit = positiveInt(this.config.get(ENV[bucket]), DEFAULTS[bucket]);
            const windowMs = positiveInt(this.config.get('RATE_LIMIT_WINDOW_SECONDS'), 60) * 1000;
            l = new RateLimiter(limit, windowMs, () => this.clock());
            this.limiters.set(bucket, l);
        }
        return l;
    }
};
RateLimitGuard = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [Reflector,
        ConfigService])
], RateLimitGuard);
export { RateLimitGuard };
export function RateLimit(bucket) {
    return applyDecorators(SetMetadata(KEY, bucket), UseGuards(RateLimitGuard));
}
//# sourceMappingURL=rate-limit.guard.js.map