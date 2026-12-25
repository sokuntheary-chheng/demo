var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
import { afterEach, beforeEach, describe, expect, it } from '@jest/globals';
import { Body, Controller, HttpCode, Module, Post } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { ApiExceptionFilter } from './api-exception.filter.js';
import { RateLimit } from './rate-limit.guard.js';
let ProbeController = class ProbeController {
    analyses(body) {
        return { ok: true, body };
    }
    ai() {
        return { ok: true };
    }
    open() {
        return { ok: true };
    }
};
__decorate([
    Post('analyses'),
    RateLimit('analyses'),
    HttpCode(201),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], ProbeController.prototype, "analyses", null);
__decorate([
    Post('ai'),
    RateLimit('ai'),
    HttpCode(200),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], ProbeController.prototype, "ai", null);
__decorate([
    Post('open'),
    HttpCode(200),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], ProbeController.prototype, "open", null);
ProbeController = __decorate([
    Controller('probe')
], ProbeController);
async function build(env, trustProxy = false) {
    let ProbeModule = class ProbeModule {
    };
    ProbeModule = __decorate([
        Module({ imports: [ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true, load: [() => env] })], controllers: [ProbeController] })
    ], ProbeModule);
    const moduleRef = await Test.createTestingModule({ imports: [ProbeModule] }).compile();
    const app = moduleRef.createNestApplication();
    app.set('trust proxy', trustProxy);
    app.useGlobalFilters(new ApiExceptionFilter());
    await app.init();
    return app;
}
describe('RateLimit guard', () => {
    let app;
    afterEach(async () => {
        await app.close();
    });
    describe('with limits of 2 analyses and 1 AI question per window', () => {
        beforeEach(async () => {
            app = await build({ RATE_LIMIT_ANALYSES: '2', RATE_LIMIT_AI: '1', RATE_LIMIT_WINDOW_SECONDS: '60' });
        });
        const post = (path) => request(app.getHttpServer()).post(path).send({});
        it('lets requests through up to the limit and reports the quota in headers', async () => {
            const first = await post('/probe/analyses').expect(201);
            expect(first.headers['ratelimit-limit']).toBe('2');
            expect(first.headers['ratelimit-remaining']).toBe('1');
            const second = await post('/probe/analyses').expect(201);
            expect(second.headers['ratelimit-remaining']).toBe('0');
        });
        it('answers 429 in the standard error shape with Retry-After once the limit is passed', async () => {
            await post('/probe/analyses');
            await post('/probe/analyses');
            const res = await post('/probe/analyses').expect(429);
            expect(res.body.error).toMatchObject({ code: 'rate_limited', details: { limit: 2 } });
            expect(res.body.error.message).toMatch(/Try again in \d+ seconds/);
            expect(Number(res.headers['retry-after'])).toBeGreaterThanOrEqual(1);
            expect(Number(res.headers['retry-after'])).toBeLessThanOrEqual(60);
        });
        it('limits the analyst separately from analyses', async () => {
            await post('/probe/ai').expect(200);
            await post('/probe/ai').expect(429);
            await post('/probe/analyses').expect(201);
        });
        it('does not touch routes without a bucket', async () => {
            for (let i = 0; i < 5; i++)
                await post('/probe/open').expect(200);
        });
        it('lets the body parser reject malformed JSON first (cheap, not counted), while every parsed request is counted', async () => {
            await request(app.getHttpServer()).post('/probe/analyses').send('not json').set('content-type', 'application/json').expect(400);
            await post('/probe/analyses').expect(201);
            await post('/probe/analyses').expect(201);
            await post('/probe/analyses').expect(429);
        });
    });
    it('ignores X-Forwarded-For unless a proxy is trusted, so clients cannot dodge the limit by faking it', async () => {
        app = await build({ RATE_LIMIT_ANALYSES: '1' }, false);
        await request(app.getHttpServer()).post('/probe/analyses').set('X-Forwarded-For', '9.9.9.1').send({}).expect(201);
        await request(app.getHttpServer()).post('/probe/analyses').set('X-Forwarded-For', '9.9.9.2').send({}).expect(429);
    });
    it('limits each client IP separately behind a trusted proxy', async () => {
        app = await build({ RATE_LIMIT_ANALYSES: '1' }, 1);
        const post = (ip) => request(app.getHttpServer()).post('/probe/analyses').set('X-Forwarded-For', ip).send({});
        await post('9.9.9.1').expect(201);
        await post('9.9.9.1').expect(429);
        await post('9.9.9.2').expect(201);
    });
    it('can be switched off', async () => {
        app = await build({ RATE_LIMIT_ENABLED: 'false', RATE_LIMIT_ANALYSES: '1' });
        for (let i = 0; i < 4; i++)
            await request(app.getHttpServer()).post('/probe/analyses').send({}).expect(201);
    });
    it('falls back to defaults for missing or invalid settings', async () => {
        app = await build({ RATE_LIMIT_ANALYSES: 'banana', RATE_LIMIT_WINDOW_SECONDS: '-5' });
        for (let i = 0; i < 30; i++)
            await request(app.getHttpServer()).post('/probe/analyses').send({}).expect(201);
        await request(app.getHttpServer()).post('/probe/analyses').send({}).expect(429);
    });
});
//# sourceMappingURL=rate-limit.guard.spec.js.map