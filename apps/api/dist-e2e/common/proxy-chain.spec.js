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
import { afterEach, describe, it } from '@jest/globals';
import { Body, Controller, HttpCode, Module, Post } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { ApiExceptionFilter } from './api-exception.filter.js';
import { RateLimit } from './rate-limit.guard.js';
import { parseTrustProxy } from './trust-proxy.js';
let ProbeController = class ProbeController {
    analyses(body) {
        return { ok: true, body };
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
ProbeController = __decorate([
    Controller('probe')
], ProbeController);
async function build(trustProxy) {
    const env = { RATE_LIMIT_ANALYSES: '1', RATE_LIMIT_WINDOW_SECONDS: '60' };
    let ProbeModule = class ProbeModule {
    };
    ProbeModule = __decorate([
        Module({ imports: [ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true, load: [() => env] })], controllers: [ProbeController] })
    ], ProbeModule);
    const moduleRef = await Test.createTestingModule({ imports: [ProbeModule] }).compile();
    const app = moduleRef.createNestApplication();
    app.set('trust proxy', parseTrustProxy(trustProxy));
    app.useGlobalFilters(new ApiExceptionFilter());
    await app.init();
    return app;
}
const VERCEL = '76.76.21.9';
describe('real client address through Vercel and Render', () => {
    let app;
    afterEach(async () => {
        await app.close();
    }, 30_000);
    const post = (xff) => request(app.getHttpServer()).post('/probe/analyses').set('X-Forwarded-For', xff).send({});
    it('with TRUST_PROXY=2 each visitor has their own counter', async () => {
        app = await build('2');
        await post(`198.51.100.1, ${VERCEL}`).expect(201);
        await post(`198.51.100.1, ${VERCEL}`).expect(429);
        await post(`198.51.100.2, ${VERCEL}`).expect(201);
    }, 30_000);
    it('with TRUST_PROXY=2 a made-up leading address does not change whose counter is used', async () => {
        app = await build('2');
        await post(`198.51.100.1, ${VERCEL}`).expect(201);
        await post(`6.6.6.6, 198.51.100.1, ${VERCEL}`).expect(429);
        await post(`7.7.7.7, 8.8.8.8, 198.51.100.1, ${VERCEL}`).expect(429);
    }, 30_000);
    it('with TRUST_PROXY=1 every visitor would share Vercel\'s counter, which is why the hosted setup needs 2', async () => {
        app = await build('1');
        await post(`198.51.100.1, ${VERCEL}`).expect(201);
        await post(`198.51.100.2, ${VERCEL}`).expect(429);
    }, 30_000);
});
//# sourceMappingURL=proxy-chain.spec.js.map