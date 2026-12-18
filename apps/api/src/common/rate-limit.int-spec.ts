import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../app.module.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ApiExceptionFilter } from './api-exception.filter.js';

// The real routes with the real modules. Needs the Docker database like the other *.int-spec.ts files.
process.env.WARMUP = 'false';
process.env.RATE_LIMIT_ENABLED = 'true';
process.env.RATE_LIMIT_ANALYSES = '2';
process.env.RATE_LIMIT_AI = '1';
process.env.RATE_LIMIT_WINDOW_SECONDS = '60';

describe('rate limits on the real routes', () => {
  let app: INestApplication;
  const created: string[] = [];

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalFilters(new ApiExceptionFilter());
    await app.init();
  }, 60_000);

  afterAll(async () => {
    const prisma = app.get(PrismaService);
    const rows = await prisma.locationAnalysis.findMany({ where: { id: { in: created } }, select: { candidateLocationId: true } });
    await prisma.locationAnalysis.deleteMany({ where: { id: { in: created } } });
    await prisma.candidateLocation.deleteMany({ where: { id: { in: rows.map((r) => r.candidateLocationId) } } });
    await app.close();
  });

  it('answers 429 on POST /analyses after the per-IP limit, and keeps GET /analyses/:id open', async () => {
    const body = { lng: 104.9255, lat: 11.5528, radiusM: 500, businessTypeId: 'specialty-cafe' };
    const one = await request(app.getHttpServer()).post('/analyses').send(body).expect(201);
    const two = await request(app.getHttpServer()).post('/analyses').send(body).expect(201);
    created.push(one.body.id, two.body.id);
    const three = await request(app.getHttpServer()).post('/analyses').send(body).expect(429);
    expect(three.body.error.code).toBe('rate_limited');
    expect(three.headers['retry-after']).toBeDefined();
    await request(app.getHttpServer()).get(`/analyses/${one.body.id}`).expect(200);
  }, 60_000);

  it('answers 429 on POST /ai/explain after the per-IP limit, even for invalid requests', async () => {
    await request(app.getHttpServer()).post('/ai/explain').send({ analysisIds: [], question: 'x' }).expect(422);
    const res = await request(app.getHttpServer()).post('/ai/explain').send({ analysisIds: [], question: 'x' }).expect(429);
    expect(res.body.error.code).toBe('rate_limited');
  });
});
