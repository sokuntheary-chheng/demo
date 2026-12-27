import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../app.module.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { signIn, type TestSession } from '../testing/session.js';
import { ApiExceptionFilter } from './api-exception.filter.js';

process.env.WARMUP = 'false';
process.env.RATE_LIMIT_ENABLED = 'true';
process.env.RATE_LIMIT_ANALYSES = '100';
process.env.DAILY_ANALYSES_PER_ACCOUNT = '2';

describe('daily limit per account', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const sessions: TestSession[] = [];
  const created: string[] = [];
  const body = { lng: 104.9255, lat: 11.5528, radiusM: 500, businessTypeId: 'specialty-cafe' };
  const post = (session: TestSession) => request(app.getHttpServer()).post('/analyses').set('Cookie', session.cookie).send(body);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalFilters(new ApiExceptionFilter());
    await app.init();
    prisma = app.get(PrismaService);
    sessions.push(await signIn(prisma), await signIn(prisma));
  }, 180_000);

  afterAll(async () => {
    const rows = await prisma.locationAnalysis.findMany({ where: { id: { in: created } }, select: { candidateLocationId: true } });
    await prisma.locationAnalysis.deleteMany({ where: { id: { in: created } } });
    await prisma.candidateLocation.deleteMany({ where: { id: { in: rows.map((r) => r.candidateLocationId) } } });
    for (const session of sessions) await session.remove();
    await app.close();
  });

  it('stops one account at its limit and leaves another account alone', async () => {
    const [first, second] = sessions;
    for (let i = 0; i < 2; i++) created.push((await post(first).expect(201)).body.id);
    const refused = await post(first).expect(429);
    expect(refused.body.error.code).toBe('rate_limited');
    expect(refused.headers['retry-after']).toBeDefined();
    created.push((await post(second).expect(201)).body.id);
  }, 60_000);
});
