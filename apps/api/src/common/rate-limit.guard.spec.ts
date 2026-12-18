import { afterEach, beforeEach, describe, expect, it } from '@jest/globals';
import { Body, Controller, HttpCode, INestApplication, Module, Post } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { ApiExceptionFilter } from './api-exception.filter.js';
import { RateLimit } from './rate-limit.guard.js';

@Controller('probe')
class ProbeController {
  @Post('analyses')
  @RateLimit('analyses')
  @HttpCode(201)
  analyses(@Body() body: unknown) {
    return { ok: true, body };
  }

  @Post('ai')
  @RateLimit('ai')
  @HttpCode(200)
  ai() {
    return { ok: true };
  }

  @Post('open')
  @HttpCode(200)
  open() {
    return { ok: true };
  }
}

async function build(env: Record<string, string>, trustProxy: boolean | number = false): Promise<INestApplication> {
  @Module({ imports: [ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true, load: [() => env] })], controllers: [ProbeController] })
  class ProbeModule {}
  const moduleRef = await Test.createTestingModule({ imports: [ProbeModule] }).compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>();
  app.set('trust proxy', trustProxy);
  app.useGlobalFilters(new ApiExceptionFilter());
  await app.init();
  return app;
}

describe('RateLimit guard', () => {
  let app: INestApplication;
  afterEach(async () => {
    await app.close();
  });

  describe('with limits of 2 analyses and 1 AI question per window', () => {
    beforeEach(async () => {
      app = await build({ RATE_LIMIT_ANALYSES: '2', RATE_LIMIT_AI: '1', RATE_LIMIT_WINDOW_SECONDS: '60' });
    });
    const post = (path: string) => request(app.getHttpServer()).post(path).send({});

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
      for (let i = 0; i < 5; i++) await post('/probe/open').expect(200);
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
    const post = (ip: string) => request(app.getHttpServer()).post('/probe/analyses').set('X-Forwarded-For', ip).send({});
    await post('9.9.9.1').expect(201);
    await post('9.9.9.1').expect(429);
    await post('9.9.9.2').expect(201);
  });

  it('can be switched off', async () => {
    app = await build({ RATE_LIMIT_ENABLED: 'false', RATE_LIMIT_ANALYSES: '1' });
    for (let i = 0; i < 4; i++) await request(app.getHttpServer()).post('/probe/analyses').send({}).expect(201);
  });

  it('falls back to defaults for missing or invalid settings', async () => {
    app = await build({ RATE_LIMIT_ANALYSES: 'banana', RATE_LIMIT_WINDOW_SECONDS: '-5' });
    for (let i = 0; i < 30; i++) await request(app.getHttpServer()).post('/probe/analyses').send({}).expect(201);
    await request(app.getHttpServer()).post('/probe/analyses').send({}).expect(429);
  });
});
