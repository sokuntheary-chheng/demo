import { afterAll, beforeAll, describe, expect, it, jest } from '@jest/globals';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AnalystService } from '../ai/analyst.service.js';
import { AppModule } from '../app.module.js';
import { ApiExceptionFilter } from '../common/api-exception.filter.js';
import { ComparisonsService } from '../comparison/comparisons.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { signIn, type TestSession } from '../testing/session.js';
import { AnalysisService } from './analysis.service.js';

// Needs the Docker database with the seed and the loaded data.
process.env.WARMUP = 'false';
process.env.RATE_LIMIT_ENABLED = 'false';
process.env.RUN_WORKER_ENABLED = 'false';

/** Marks this run's rows; rounded so the value reads back from jsonb exactly. */
const LNG = Number((104.9255 + Math.random() / 10_000).toFixed(7));
const LAT = 11.5528;
const NAME = `it-write-auth-${Date.now()}`;
const UUIDS = ['00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002'];

const BODIES: Record<string, object> = {
  '/analyses': { lng: LNG, lat: LAT, radiusM: 500, businessTypeId: 'specialty-cafe' },
  '/comparisons': { analysisIds: UUIDS, name: NAME },
  '/ai/explain': { analysisIds: [UUIDS[0]], question: 'Why does this score that way?' },
};

describe('writing analyses and comparisons and asking the analyst need a session', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let caller: TestSession;
  let victim: TestSession;
  const refused: TestSession[] = [];
  const analysisIds: string[] = [];
  const comparisonIds: string[] = [];
  const post = (path: string, body: object, cookie?: string) => {
    const call = request(app.getHttpServer()).post(path);
    return (cookie ? call.set('Cookie', cookie) : call).send(body);
  };

  const stored = async () => ({
    analyses: await prisma.locationAnalysis.count({ where: { inputSnapshot: { path: ['request', 'lng'], equals: LNG } } }),
    comparisons: await prisma.locationComparison.count({ where: { name: NAME } }),
  });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalFilters(new ApiExceptionFilter());
    await app.init();
    prisma = app.get(PrismaService);
    caller = await signIn(prisma);
    victim = await signIn(prisma);
  }, 60_000);

  afterAll(async () => {
    jest.restoreAllMocks();
    const rows = await prisma.locationAnalysis.findMany({ where: { id: { in: analysisIds } }, select: { candidateLocationId: true } });
    await prisma.locationComparison.deleteMany({ where: { id: { in: comparisonIds } } });
    await prisma.locationAnalysis.deleteMany({ where: { id: { in: analysisIds } } });
    await prisma.candidateLocation.deleteMany({ where: { id: { in: rows.map((r) => r.candidateLocationId) } } });
    for (const session of [caller, victim, ...refused]) await session.remove();
    await app.close();
  });

  it('answers 401 without a usable session, and does no work and stores nothing', async () => {
    const past = new Date(Date.now() - 60_000);
    const revoked = await signIn(prisma);
    const expired = await signIn(prisma);
    const suspended = await signIn(prisma);
    refused.push(revoked, expired, suspended);
    await prisma.session.update({ where: { id: revoked.sessionId }, data: { revokedAt: past } });
    await prisma.session.update({ where: { id: expired.sessionId }, data: { expiresAt: past } });
    await prisma.user.update({ where: { id: suspended.userId }, data: { isActive: false } });
    const work = [
      jest.spyOn(app.get(AnalysisService), 'create'),
      jest.spyOn(app.get(ComparisonsService), 'create'),
      jest.spyOn(app.get(AnalystService), 'explain'),
    ];

    const cookies = [undefined, 'w2o_session=not-a-real-token', 'w2o_session=%', revoked.cookie, expired.cookie, suspended.cookie];
    for (const [path, body] of Object.entries(BODIES)) {
      for (const cookie of cookies) {
        const res = await post(`${path}?userId=${victim.userId}`, { ...body, userId: victim.userId }, cookie).set('X-User-Id', victim.userId);
        expect({ path, cookie, status: res.status }).toEqual({ path, cookie, status: 401 });
        expect(res.body.error.code).toBe('unauthenticated');
      }
    }
    for (const spy of work) expect(spy).not.toHaveBeenCalled();
    expect(await stored()).toEqual({ analyses: 0, comparisons: 0 });
    jest.restoreAllMocks();
  });

  it('works for a signed-in user, and a user id in the request changes nothing', async () => {
    const forged = (body: object) => ({ ...body, userId: victim.userId, role: 'super_admin' });
    for (let i = 0; i < 2; i++) {
      const res = await post(`/analyses?userId=${victim.userId}`, forged(BODIES['/analyses']), caller.cookie).set('X-User-Id', victim.userId).expect(201);
      analysisIds.push(res.body.id);
    }
    const compared = await post('/comparisons', forged({ analysisIds, name: NAME }), caller.cookie).set('X-User-Id', victim.userId).expect(201);
    comparisonIds.push(compared.body.id);
    await post('/ai/explain', forged({ analysisIds: [analysisIds[0]], question: 'Why does this score that way?' }), caller.cookie).expect(200);

    expect(await stored()).toEqual({ analyses: 2, comparisons: 1 });
    expect(await prisma.locationComparison.count({ where: { userId: { in: [victim.userId, caller.userId] } } })).toBe(0);
    expect(await prisma.discoverySearch.count({ where: { userId: victim.userId } })).toBe(0);
  }, 60_000);

  it('leaves reading a guest analysis and comparison by id open', async () => {
    await request(app.getHttpServer()).get(`/analyses/${analysisIds[0]}`).expect(200);
    await request(app.getHttpServer()).get(`/comparisons/${comparisonIds[0]}`).expect(200);
  });
});
