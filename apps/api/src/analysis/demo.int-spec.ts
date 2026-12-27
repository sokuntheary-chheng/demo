import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../app.module.js';
import { ApiExceptionFilter } from '../common/api-exception.filter.js';
import { DemoService } from './demo.service.js';
import { signIn, type TestSession } from '../testing/session.js';

// Needs the Docker database with the seed and the loaded data. It removes the demo candidates at the end.
process.env.WARMUP = 'false';
process.env.RATE_LIMIT_ENABLED = 'false';

describe('demo candidates against PostGIS', () => {
  let app: INestApplication;
  let demo: DemoService;
  let hadDemo = false;
  let session: TestSession;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalFilters(new ApiExceptionFilter());
    await app.init();
    demo = app.get(DemoService);
    const { PrismaService } = await import('../prisma/prisma.service.js');
    session = await signIn(app.get(PrismaService));
    hadDemo = (await demo.list()).length > 0;
    await demo.reset();
  }, 60_000);

  afterAll(async () => {
    await demo.reset();
    if (hadDemo) await demo.seed();
    await session.remove();
    await app.close();
  }, 60_000);

  it('starts empty, seeds three labelled candidates with the expected 1 km scores, and seeds idempotently', async () => {
    expect((await request(app.getHttpServer()).get('/demo/sites').expect(200)).body.items).toEqual([]);

    const first = await demo.seed();
    expect(first.created).toHaveLength(3);
    const second = await demo.seed();
    expect(second.created).toEqual([]);
    expect(second.existing).toHaveLength(3);

    const res = await request(app.getHttpServer()).get('/demo/sites').expect(200);
    expect(res.body.note).toMatch(/not listings or recommendations/);
    const byLabel = Object.fromEntries(res.body.items.map((a: { label: string; total: number; radiusM: number }) => [a.label, a]));
    expect(Object.keys(byLabel).sort()).toEqual(['Demo candidate: Chamkar Mon', 'Demo candidate: Sen Sok', 'Demo candidate: Toul Kork']);
    expect(res.body.items.map((a: { label: string }) => a.label)).toEqual(['Demo candidate: Chamkar Mon', 'Demo candidate: Sen Sok', 'Demo candidate: Toul Kork']);
    expect(byLabel['Demo candidate: Sen Sok'].total).toBe(35);
    expect(Math.abs(byLabel['Demo candidate: Toul Kork'].total - 79)).toBeLessThanOrEqual(1);
    expect(Math.abs(byLabel['Demo candidate: Chamkar Mon'].total - 88)).toBeLessThanOrEqual(1);
    for (const a of res.body.items) expect(a.radiusM).toBe(1000);
  }, 60_000);

  it('a comparison of the demo candidates is removed with them, and nothing else is touched', async () => {
    const items = (await request(app.getHttpServer()).get('/demo/sites').expect(200)).body.items as Array<{ id: string }>;
    const other = await request(app.getHttpServer())
      .post('/analyses')
      .set('Cookie', session.cookie)
      .send({ lng: 104.9255, lat: 11.5528, radiusM: 1000, businessTypeId: 'specialty-cafe' })
      .expect(201);
    await request(app.getHttpServer()).post('/comparisons').set('Cookie', session.cookie).send({ analysisIds: items.map((i) => i.id) }).expect(201);

    const removed = await demo.reset();
    expect(removed).toEqual({ analyses: 3, comparisons: 1 });
    expect((await request(app.getHttpServer()).get('/demo/sites').expect(200)).body.items).toEqual([]);
    await request(app.getHttpServer()).get(`/analyses/${other.body.id}`).expect(200);

    await request(app.getHttpServer()).get(`/analyses/${other.body.id}`).expect(200);
    const { PrismaService } = await import('../prisma/prisma.service.js');
    const prisma = app.get(PrismaService);
    const row = await prisma.locationAnalysis.findUnique({ where: { id: other.body.id }, select: { candidateLocationId: true } });
    await prisma.locationAnalysis.delete({ where: { id: other.body.id } });
    await prisma.candidateLocation.delete({ where: { id: row!.candidateLocationId } });
  }, 60_000);
});
