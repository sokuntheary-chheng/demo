import { afterEach, describe, it } from '@jest/globals';
import { Body, Controller, HttpCode, INestApplication, Module, Post } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { ApiExceptionFilter } from './api-exception.filter.js';
import { RateLimit } from './rate-limit.guard.js';
import { parseTrustProxy } from './trust-proxy.js';

@Controller('probe')
class ProbeController {
  @Post('analyses')
  @RateLimit('analyses')
  @HttpCode(201)
  analyses(@Body() body: unknown) {
    return { ok: true, body };
  }
}

async function build(trustProxy: string): Promise<INestApplication> {
  const env = { RATE_LIMIT_ANALYSES: '1', RATE_LIMIT_WINDOW_SECONDS: '60' };
  @Module({ imports: [ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true, load: [() => env] })], controllers: [ProbeController] })
  class ProbeModule {}
  const moduleRef = await Test.createTestingModule({ imports: [ProbeModule] }).compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>();
  app.set('trust proxy', parseTrustProxy(trustProxy));
  app.useGlobalFilters(new ApiExceptionFilter());
  await app.init();
  return app;
}

const VERCEL = '76.76.21.9';

/**
 * Hosted path: visitor, then Vercel (which sets X-Forwarded-For to the visitor's address), then Render's balancer
 * (which appends the address that connected to it, Vercel's). The API socket is Render's balancer. So the API sees
 * "visitor, vercel" and must trust two hops to land on the visitor.
 */
describe('real client address through Vercel and Render', () => {
  let app: INestApplication;
  afterEach(async () => {
    await app.close();
  }, 30_000);
  const post = (xff: string) => request(app.getHttpServer()).post('/probe/analyses').set('X-Forwarded-For', xff).send({});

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
