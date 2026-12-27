import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { readFileSync } from 'node:fs';
import request from 'supertest';
import { AppModule } from '../app.module.js';
import { ApiExceptionFilter } from '../common/api-exception.filter.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { signIn, type TestSession } from '../testing/session.js';

// Needs the Docker database with migrations, seed and data/pipeline/load_bundles.py applied.
process.env.WARMUP = 'false';
process.env.RATE_LIMIT_ENABLED = 'false';

const root = new URL('../../../../', import.meta.url);
const sites = Object.fromEntries(
  (JSON.parse(readFileSync(new URL('packages/scoring/test/vectors/pop_multi.json', root), 'utf8')) as Array<{ id: string; lng: number; lat: number }>).map((s) => [s.id, s]),
);

describe('comparisons and the analyst against PostGIS', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let session: TestSession;
  const analysisIds: string[] = [];
  const comparisonIds: string[] = [];
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalFilters(new ApiExceptionFilter());
    await app.init();
    prisma = app.get(PrismaService);
    session = await signIn(prisma);
    for (const id of ['bkk1-st282', 'sensok-st1003', 'ttp-st155']) {
      const res = await request(app.getHttpServer())
        .post('/analyses')
        .set('Cookie', session.cookie)
        .send({ lng: sites[id].lng, lat: sites[id].lat, radiusM: 1000, businessTypeId: 'specialty-cafe' })
        .expect(201);
      ids[id] = res.body.id;
      analysisIds.push(res.body.id);
    }
  }, 60_000);

  afterAll(async () => {
    const rows = await prisma.locationAnalysis.findMany({ where: { id: { in: analysisIds } }, select: { candidateLocationId: true } });
    await prisma.locationComparison.deleteMany({ where: { id: { in: comparisonIds } } });
    await prisma.locationAnalysis.deleteMany({ where: { id: { in: analysisIds } } });
    await prisma.candidateLocation.deleteMany({ where: { id: { in: rows.map((r) => r.candidateLocationId) } } });
    await session.remove();
    await app.close();
  });

  const post = (path: string, body: unknown) => request(app.getHttpServer()).post(path).set('Cookie', session.cookie).send(body as object);

  it('ranks stored analyses, stores the comparison and returns it by id', async () => {
    const res = await post('/comparisons', { analysisIds: [ids['sensok-st1003'], ids['bkk1-st282'], ids['ttp-st155']], name: 'Test shortlist' }).expect(201);
    comparisonIds.push(res.body.id);
    expect(res.body.items.map((i: { rank: number }) => i.rank)).toEqual([1, 2, 3]);
    const totals = res.body.items.map((i: { total: number }) => i.total);
    expect([...totals].sort((x: number, y: number) => y - x)).toEqual(totals);
    expect(res.body.items[2].analysisId).toBe(ids['sensok-st1003']);
    expect(res.body.items[2].label).toBe('Site A');
    expect(res.body.leaderAnalysisId).toBe(res.body.items[0].analysisId);
    expect(res.body.class).toBe('calculated');

    const fetched = await request(app.getHttpServer()).get(`/comparisons/${res.body.id}`).expect(200);
    expect(fetched.body).toEqual(res.body);
    const rows = await prisma.comparisonItem.findMany({ where: { comparisonId: res.body.id }, orderBy: { displayOrder: 'asc' } });
    expect(rows.map((r) => r.locationAnalysisId)).toEqual(res.body.items.map((i: { analysisId: string }) => i.analysisId));
  });

  it('rejects bad comparisons with the one error shape', async () => {
    const one = await post('/comparisons', { analysisIds: [ids['bkk1-st282']] }).expect(422);
    expect(one.body.error.code).toBe('validation_failed');
    await post('/comparisons', { analysisIds: [ids['bkk1-st282'], ids['bkk1-st282']] }).expect(422);
    const unknown = await post('/comparisons', { analysisIds: [ids['bkk1-st282'], '00000000-0000-4000-8000-000000000000'] }).expect(404);
    expect(unknown.body.error.code).toBe('analysis_not_found');
    await request(app.getHttpServer()).get('/comparisons/00000000-0000-4000-8000-000000000000').expect(404);
  });

  it('answers "why is A better than B" from the stored analyses only', async () => {
    const res = await post('/ai/explain', { analysisIds: [ids['bkk1-st282'], ids['sensok-st1003']], question: 'Why is Site A better than Site B?' }).expect(200);
    expect(res.body).toMatchObject({ provider: 'rules', intent: 'compare', fallback: null });
    expect(res.body.answer).toMatch(/Site A is \d+ points ahead of Site B/);
    expect(res.body.citedFields).toEqual(expect.arrayContaining(['comparison.gapToSecond', 'comparison.leaderLabel']));
    expect(res.body.caveats.join(' ')).toMatch(/not a prediction/);
  });

  it('explains one site, lists competitors and states limitations', async () => {
    const explain = await post('/ai/explain', { analysisIds: [ids['bkk1-st282']], question: 'Why does this score that way?' }).expect(200);
    expect(explain.body.answer).toMatch(/suitability \d+\/100/);
    const competitors = await post('/ai/explain', { analysisIds: [ids['bkk1-st282']], question: 'Who are the competitors?' }).expect(200);
    expect(competitors.body.answer).toMatch(/mapped competitors within 1000 m/);
    const limits = await post('/ai/explain', { analysisIds: [ids['bkk1-st282']], question: 'How reliable is this data?' }).expect(200);
    expect(limits.body.answer).toMatch(/ODbL 1.0/);
  });

  it('does not invent answers for rent, profit or placement questions', async () => {
    const res = await post('/ai/explain', { analysisIds: [ids['bkk1-st282']], question: 'How much profit will I make?' }).expect(200);
    expect(res.body.intent).toBe('unsupported');
    expect(res.body.citedFields).toEqual([]);
    expect(res.body.answer).toMatch(/no rent, price, sales or profit data/);
  });

  it('validates the analyst request', async () => {
    await post('/ai/explain', { analysisIds: [], question: 'x' }).expect(422);
    const missing = await post('/ai/explain', { analysisIds: ['00000000-0000-4000-8000-000000000000'], question: 'why?' }).expect(404);
    expect(missing.body.error.code).toBe('analysis_not_found');
  });
});
