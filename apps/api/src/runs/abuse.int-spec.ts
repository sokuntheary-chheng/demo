import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { MAX_ACTIVE_RUNS } from '@where2open/contracts';
import { AppModule } from '../app.module.js';
import { ApiExceptionFilter } from '../common/api-exception.filter.js';
import { hashPassword } from '../identity/password.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { signIn, type TestSession } from '../testing/session.js';
import { RunScorer } from './run-scorer.js';
import { RunWorker } from './run-worker.service.js';

process.env.WARMUP = 'false';
process.env.RATE_LIMIT_ENABLED = 'false';
process.env.RUN_WORKER_ENABLED = 'false';

const PASSWORD = 'correct horse battery';

describe('abuse controls under parallel requests', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let districtId: string;
  const sessions: TestSession[] = [];
  const api = () => request(app.getHttpServer());

  async function user(): Promise<TestSession> {
    const session = await signIn(prisma);
    sessions.push(session);
    return session;
  }

  async function draft(session: TestSession): Promise<string> {
    const created = await api().post('/analysis-runs').set('Cookie', session.cookie).send({ businessTypeId: 'specialty-cafe' }).expect(201);
    await api()
      .patch(`/analysis-runs/${created.body.id}`)
      .set('Cookie', session.cookie)
      .send({ step: 6, inputs: { targetCustomers: ['students'], area: { city: 'phnom-penh', districtId } } })
      .expect(200);
    return created.body.id as string;
  }

  const generate = (session: TestSession, id: string) => api().post(`/analysis-runs/${id}/generate`).set('Cookie', session.cookie);
  const units = (userId: string) => prisma.usageRecord.count({ where: { userId, status: { in: ['reserved', 'committed'] } } });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalFilters(new ApiExceptionFilter());
    await app.init();
    prisma = app.get(PrismaService);
    const district = await prisma.geographicArea.findFirstOrThrow({ where: { name: 'Boeng Keng Kang' }, orderBy: { createdAt: 'desc' } });
    districtId = district.id;
  }, 180_000);

  afterAll(async () => {
    const userId = { in: sessions.map((s) => s.userId) };
    await prisma.analysisRun.updateMany({ where: { userId, status: 'queued' }, data: { status: 'cancelled' } });
    await app.close();
  });

  it('takes one quota unit and queues once when one draft is generated many times at once', async () => {
    const me = await user();
    const id = await draft(me);
    const answers = await Promise.all(Array.from({ length: 8 }, () => generate(me, id)));
    expect(answers.filter((a) => a.status === 202 || a.status === 200)).toHaveLength(1);
    expect(await units(me.userId)).toBe(1);
    const run = await prisma.analysisRun.findUniqueOrThrow({ where: { id } });
    expect(run.status).toBe('queued');
    const usage = await prisma.usageRecord.findUniqueOrThrow({ where: { id: run.usageRecordId! } });
    expect(usage.status).toBe('reserved');
    await api().post(`/analysis-runs/${id}/cancel`).set('Cookie', me.cookie);
  });

  it('never goes past the monthly quota or the running limit', async () => {
    const me = await user();
    const ids = [];
    for (let i = 0; i < MAX_ACTIVE_RUNS + 3; i++) ids.push(await draft(me));
    const answers = await Promise.all(ids.map((id) => generate(me, id)));
    const queued = await prisma.analysisRun.count({ where: { userId: me.userId, status: 'queued' } });
    expect(queued).toBeLessThanOrEqual(MAX_ACTIVE_RUNS);
    expect(await units(me.userId)).toBe(queued);
    expect(answers.filter((a) => a.status >= 500)).toHaveLength(0);
    for (const id of ids) await api().post(`/analysis-runs/${id}/cancel`).set('Cookie', me.cookie);
  });

  it('keeps no cells or analyses for a run that is cancelled while it works', async () => {
    const me = await user();
    const id = await draft(me);
    await generate(me, id);
    const worker = app.get(RunWorker);
    const scorer = app.get(RunScorer);
    const real = scorer.scoreCells.bind(scorer);
    scorer.scoreCells = async (...args) => {
      const cells = await real(...args);
      await prisma.analysisRun.update({ where: { id }, data: { cancelRequested: true } });
      return cells;
    };
    await prisma.runCell.create({ data: { runId: id, cellIndex: 0, lng: 104.92, lat: 11.55 } });
    try {
      await worker.runNext();
    } finally {
      scorer.scoreCells = real;
    }
    expect((await prisma.analysisRun.findUniqueOrThrow({ where: { id } })).status).toBe('cancelled');
    expect(await prisma.runCell.count({ where: { runId: id } })).toBe(0);
    expect(await prisma.locationAnalysis.count({ where: { analysisRunId: id } })).toBe(0);
    expect(await units(me.userId)).toBe(0);
  });

  it('counts parallel wrong passwords and locks the account', async () => {
    const me = await user();
    const stored = await prisma.user.update({
      where: { id: me.userId },
      data: { passwordHash: await hashPassword(PASSWORD), emailVerifiedAt: new Date() },
    });
    const login = (password: string) => api().post('/auth/login').send({ email: stored.email, password });
    const answers = await Promise.all(Array.from({ length: 20 }, () => login('wrong password here')));
    expect(answers.filter((a) => a.status === 401).length).toBeLessThanOrEqual(5);
    expect(answers.filter((a) => a.status === 429).length).toBeGreaterThanOrEqual(15);
    await login(PASSWORD).expect(429);
  });

  it('stores no more support messages than the daily cap', async () => {
    const me = await user();
    const send = () =>
      api().post('/me/support').set('Cookie', me.cookie).send({ kind: 'contact', subject: 'Cap check', message: 'A message long enough to pass.' });
    await Promise.all(Array.from({ length: 15 }, send));
    expect(await prisma.supportMessage.count({ where: { userId: me.userId } })).toBe(10);
  });
});
