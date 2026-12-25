import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../app.module.js';
import { ApiExceptionFilter } from '../common/api-exception.filter.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { RunWorker } from '../runs/run-worker.service.js';
import { DemoPoolService } from './demo-pool.service.js';
import { demoEmail, provisionDemoPool } from './demo-pool-provision.js';
import { DEMO_SAMPLES } from './demo-samples.js';

const run = Date.now();
const DOMAIN = `it-pool-${run}.where2open.test`;

process.env.WARMUP = 'false';
process.env.RATE_LIMIT_ENABLED = 'false';
process.env.RUN_WORKER_ENABLED = 'false';
process.env.EMAIL_DELIVERY = 'disabled';
process.env.DEMO_MODE = 'true';
process.env.DEMO_EMAIL_DOMAIN = DOMAIN;
process.env.DEMO_IDLE_MINUTES = '30';
process.env.DEMO_SESSION_HOURS = '4';
process.env.DEMO_SAMPLES = 'false';

const cookieOf = (res: request.Response) => (res.headers['set-cookie'] as unknown as string[])[0].split(';')[0];

describe('demo pool: server-side sign-in, locks, limits and erasing', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let pool: DemoPoolService;
  const api = () => request(app.getHttpServer());

  const accounts = () => prisma.user.findMany({ where: { email: { endsWith: `@${DOMAIN}` } }, select: { id: true, email: true } });

  async function addData(userId: string) {
    const category = await prisma.businessCategory.findFirstOrThrow();
    const config = await prisma.scoringConfig.findFirstOrThrow({ where: { ownerId: null } });
    const business = await prisma.businessProfile.create({ data: { userId, categoryId: category.id, name: 'Visitor cafe' } });
    const project = await prisma.researchProject.create({ data: { userId, businessProfileId: business.id, name: 'Visitor project' } });
    const search = await prisma.discoverySearch.create({
      data: { projectId: project.id, userId, businessProfileId: business.id, radiusM: 1000, status: 'completed' },
    });
    const [candidate] = await prisma.$queryRaw<{ id: string }[]>`
      INSERT INTO candidate_locations (discovery_search_id, label, location, generation_method)
      VALUES (${search.id}::uuid, 'Site', ST_SetSRID(ST_MakePoint(104.9, 11.56), 4326)::geography, 'manual'::"GenerationMethod")
      RETURNING id::text AS id`;
    const runRow = await prisma.analysisRun.create({
      data: { userId, businessProfileId: business.id, name: 'Visitor run', status: 'done', discoverySearchId: search.id },
    });
    const analysis = await prisma.locationAnalysis.create({
      data: { candidateLocationId: candidate.id, discoverySearchId: search.id, scoringConfigId: config.id, analysisRadiusM: 1000, analysisRunId: runRow.id },
    });
    await prisma.runCell.create({ data: { runId: runRow.id, cellIndex: 0, lng: 104.9, lat: 11.56, score: 50 } });
    await prisma.report.create({ data: { userId, runId: runRow.id, version: 1, title: 'Visitor report', data: {} } });
    await prisma.savedLocation.create({ data: { projectId: project.id, candidateLocationId: candidate.id, locationAnalysisId: analysis.id } });
    await prisma.researchNote.create({ data: { projectId: project.id, userId, content: 'a note', locationAnalysisId: analysis.id } });
    await prisma.usageRecord.create({ data: { userId, kind: 'analysis_run', periodStart: new Date(), status: 'committed' } });
    await prisma.notification.create({ data: { userId, type: 'run_done' } });
    await prisma.supportMessage.create({ data: { userId, kind: 'feedback', subject: 'Hi', message: 'Hello' } });
  }

  const rowsOf = async (userId: string) => ({
    businesses: await prisma.businessProfile.count({ where: { userId } }),
    searches: await prisma.discoverySearch.count({ where: { userId } }),
    runs: await prisma.analysisRun.count({ where: { userId } }),
    reports: await prisma.report.count({ where: { userId } }),
    usage: await prisma.usageRecord.count({ where: { userId } }),
    notes: await prisma.researchNote.count({ where: { userId } }),
    sessions: await prisma.session.count({ where: { userId } }),
  });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalFilters(new ApiExceptionFilter());
    await app.init();
    prisma = app.get(PrismaService);
    pool = app.get(DemoPoolService);
    await provisionDemoPool(prisma, { count: 2, domain: DOMAIN });
  }, 120_000);

  afterAll(async () => {
    for (const { id } of await accounts()) {
      await prisma.$transaction((tx) => pool.erase(tx, id));
      await prisma.subscriptionEvent.deleteMany({ where: { userId: id } });
      await prisma.user.delete({ where: { id } });
    }
    await app.close();
  });

  it('is announced to the web app and the provisioning can be repeated', async () => {
    expect((await api().get('/features').expect(200)).body).toEqual({ emailDelivery: 'disabled', demo: true });
    expect(await provisionDemoPool(prisma, { count: 2, domain: DOMAIN })).toEqual({ created: 0, existing: 2 });
    const rows = await prisma.user.findMany({ where: { email: { endsWith: `@${DOMAIN}` } }, include: { subscriptions: { include: { plan: true } } } });
    expect(rows).toHaveLength(2);
    for (const row of rows) {
      expect(row).toMatchObject({ isDemo: true, role: 'user' });
      expect(row.subscriptions[0].plan.code).toBe('business');
    }
  });

  it('refuses a password sign-in to a demo account, even with the right password', async () => {
    const { hashPassword } = await import('./password.js');
    await prisma.user.update({ where: { email: demoEmail(1, DOMAIN) }, data: { passwordHash: await hashPassword('a known password 1') } });
    await api().post('/auth/login').send({ email: demoEmail(1, DOMAIN), password: 'a known password 1' }).expect(401);
  });

  it('signs a visitor in with a short session, a capped quota and the sensitive actions locked', async () => {
    const first = await api().post('/auth/demo').expect(200);
    expect(first.body.user).toMatchObject({ isDemo: true, role: 'user' });
    expect(first.headers['set-cookie'][0]).toMatch(/Max-Age=14400/);
    expect(first.headers['set-cookie'][0]).toMatch(/HttpOnly/);
    const cookie = cookieOf(first);

    const sub = await api().get('/me/subscription').set('Cookie', cookie).expect(200);
    expect(sub.body.usage.quota).toBe(10);

    const locked = (res: request.Test) => res.set('Cookie', cookie).expect(403);
    expect((await locked(api().post('/me/password').send({ currentPassword: 'x'.repeat(10), newPassword: 'y'.repeat(12) }))).body.error.code).toBe('demo_locked');
    expect((await locked(api().post('/me/email-change').send({ newEmail: 'new@example.com', password: 'x'.repeat(10) }))).body.error.code).toBe('demo_locked');
    expect((await locked(api().post('/me/delete').send({ password: 'x'.repeat(10) }))).body.error.code).toBe('demo_locked');

    const profile = await api().put('/me/profile').set('Cookie', cookie).send({ fullName: 'Rude Name', language: 'km' }).expect(200);
    expect(profile.body.user).toMatchObject({ fullName: 'Demo visitor', language: 'km' });
  });

  it('gives each visitor their own account, says busy when none is free, and never reuses one that is in use', async () => {
    const second = await api().post('/auth/demo').expect(200);
    const emails = new Set(
      (await prisma.session.findMany({ where: { revokedAt: null, user: { email: { endsWith: `@${DOMAIN}` } } }, select: { user: { select: { email: true } } } })).map((s) => s.user.email),
    );
    expect(emails.size).toBe(2);
    expect(second.body.user.isDemo).toBe(true);
    const busy = await api().post('/auth/demo').expect(503);
    expect(busy.body.error.code).toBe('demo_busy');
  });

  it('erases an idle account completely, children before parents, and ends its session', async () => {
    const [target] = await accounts();
    await addData(target.id);
    const before = await rowsOf(target.id);
    expect(before).toMatchObject({ businesses: 1, searches: 1, runs: 1, reports: 1, usage: 1, notes: 1 });
    expect(before.sessions).toBeGreaterThan(0);

    const stale = new Date(Date.now() - 31 * 60_000);
    await prisma.session.updateMany({ where: { userId: target.id }, data: { lastSeenAt: stale } });
    const other = (await accounts()).find((a) => a.id !== target.id)!;
    expect(await pool.sweep()).toBe(1);

    expect(await rowsOf(target.id)).toEqual({ businesses: 0, searches: 0, runs: 0, reports: 0, usage: 0, notes: 0, sessions: 0 });
    expect(await prisma.$queryRaw`SELECT 1 FROM candidate_locations c JOIN discovery_searches s ON s.id = c.discovery_search_id WHERE s.user_id = ${target.id}::uuid`).toHaveLength(0);
    expect((await rowsOf(other.id)).sessions).toBeGreaterThan(0);
    expect(await prisma.user.count({ where: { id: target.id } })).toBe(1);
  });

  it('wipes a returning account before the next visitor gets it, prefers a clean one, and caps usage at 10', async () => {
    const sessions = await prisma.session.findMany({ where: { user: { email: { endsWith: `@${DOMAIN}` } } }, select: { userId: true } });
    const usedId = sessions[0].userId;
    const freshId = (await accounts()).find((a) => a.id !== usedId)!.id;

    await prisma.session.updateMany({ where: { userId: usedId }, data: { lastSeenAt: new Date(Date.now() - 31 * 60_000) } });
    await addData(usedId);

    const first = await api().post('/auth/demo').expect(200);
    expect((await api().get('/me').set('Cookie', cookieOf(first)).expect(200)).body.user.id).toBe(freshId);
    expect((await rowsOf(usedId)).businesses).toBe(1);

    const second = await api().post('/auth/demo').expect(200);
    const cookie = cookieOf(second);
    expect((await api().get('/me').set('Cookie', cookie).expect(200)).body.user.id).toBe(usedId);
    expect(await rowsOf(usedId)).toMatchObject({ businesses: 0, searches: 0, runs: 0, reports: 0, usage: 0, notes: 0 });

    for (let i = 0; i < 10; i++) await prisma.usageRecord.create({ data: { userId: usedId, kind: 'analysis_run', periodStart: new Date(), status: 'committed' } });
    const sub = await api().get('/me/subscription').set('Cookie', cookie).expect(200);
    expect(sub.body.usage).toMatchObject({ used: 10, quota: 10, remaining: 0 });
  });

  it('lists only free accounts, hands a named account to one visitor at a time, and frees it on sign-out', async () => {
    await prisma.session.updateMany({ where: { user: { email: { endsWith: `@${DOMAIN}` } } }, data: { revokedAt: new Date() } });
    const raw = async () => (await api().get('/auth/demo/accounts').expect(200)).body as { accounts: { slot: string; email: string }[]; total: number };
    const list = async () => {
      const body = await raw();
      return { accounts: body.accounts.map((a) => a.slot), total: body.total };
    };
    expect(await list()).toEqual({ accounts: ['demo01', 'demo02'], total: 2 });
    expect((await raw()).accounts[0]).toEqual({ slot: 'demo01', email: demoEmail(1, DOMAIN) });

    const mine = await api().post('/auth/demo').send({ account: 'demo02' }).expect(200);
    expect((await api().get('/me').set('Cookie', cookieOf(mine)).expect(200)).body.user.email).toBe(demoEmail(2, DOMAIN));
    expect(await list()).toEqual({ accounts: ['demo01'], total: 2 });

    expect((await api().post('/auth/demo').send({ account: 'demo02' }).expect(409)).body.error.code).toBe('demo_taken');
    expect((await api().post('/auth/demo').send({ account: 'nobody' }).expect(409)).body.error.code).toBe('demo_taken');
    await api().post('/auth/demo').send({ account: 'bad name!' }).expect(422);

    const other = await api().post('/auth/demo').send({ account: 'DEMO01' }).expect(200);
    expect(await list()).toEqual({ accounts: [], total: 2 });
    expect((await api().post('/auth/demo').expect(503)).body.error.code).toBe('demo_busy');

    await api().post('/auth/logout').set('Cookie', cookieOf(mine)).expect(204);
    expect(await list()).toEqual({ accounts: ['demo02'], total: 2 });
    await api().post('/auth/logout').set('Cookie', cookieOf(other)).expect(204);

    const race = await Promise.all([
      api().post('/auth/demo').send({ account: 'demo01' }),
      api().post('/auth/demo').send({ account: 'demo01' }),
    ]);
    expect(race.map((r) => r.status).sort()).toEqual([200, 409]);
  });

  it('ends a demo session shortly after the page is closed, survives a reload, and frees the account', async () => {
    const email = demoEmail(2, DOMAIN);
    const claim = await api().post('/auth/demo').send({ account: 'demo02' }).expect(200);
    const cookie = cookieOf(claim);
    const secondsLeft = async () => {
      const session = await prisma.session.findFirstOrThrow({ where: { revokedAt: null, user: { email } } });
      return (session.expiresAt.getTime() - Date.now()) / 1000;
    };
    const freeSlots = async () => ((await api().get('/auth/demo/accounts').expect(200)).body.accounts as { slot: string }[]).map((a) => a.slot);
    expect(await secondsLeft()).toBeGreaterThan(14000);

    await api().post('/auth/demo/leave').set('Cookie', cookie).send({ reason: 'later' }).expect(422);
    await api().post('/auth/demo/leave').send({ reason: 'hidden' }).expect(401);

    await api().post('/auth/demo/leave').set('Cookie', cookie).send({ reason: 'hidden' }).expect(204);
    expect(await secondsLeft()).toBeLessThanOrEqual(300);
    expect(await secondsLeft()).toBeGreaterThan(250);

    await api().post('/auth/demo/stay').set('Cookie', cookie).expect(204);
    expect(await secondsLeft()).toBeGreaterThan(14000);

    await api().post('/auth/demo/leave').set('Cookie', cookie).send({ reason: 'closing' }).expect(204);
    expect(await secondsLeft()).toBeLessThanOrEqual(20);
    await api().get('/me').set('Cookie', cookie).expect(200);
    expect(await freeSlots()).not.toContain('demo02');

    await api().post('/auth/demo/stay').set('Cookie', cookie).expect(204);
    expect(await secondsLeft()).toBeGreaterThan(14000);

    await api().post('/auth/demo/leave').set('Cookie', cookie).send({ reason: 'closing' }).expect(204);
    await prisma.session.updateMany({ where: { user: { email } }, data: { expiresAt: new Date(Date.now() - 1000) } });
    await api().get('/me').set('Cookie', cookie).expect(401);
    expect(await freeSlots()).toContain('demo02');
  });

  it('queues two sample analyses for a new visitor, outside the quota', async () => {
    const userId = (await prisma.user.findUniqueOrThrow({ where: { email: demoEmail(1, DOMAIN) } })).id;
    await prisma.$transaction((tx) => pool.erase(tx, userId));
    process.env.DEMO_SAMPLES = 'true';
    try {
      await api().post('/auth/demo').send({ account: 'demo01' }).expect(200);
    } finally {
      process.env.DEMO_SAMPLES = 'false';
    }
    const names = DEMO_SAMPLES.map((s) => s.district as string);
    if ((await prisma.geographicArea.count({ where: { name: { in: names }, areaType: 'district' } })) === 0) {
      expect(await prisma.analysisRun.count({ where: { userId } })).toBe(0);
      return;
    }
    const runs = await prisma.analysisRun.findMany({ where: { userId }, orderBy: { name: 'asc' } });
    expect(runs.map((r) => [r.name, r.status, r.usageRecordId])).toEqual(DEMO_SAMPLES.map((s) => [s.name, 'queued', null]));
    expect(await prisma.usageRecord.count({ where: { userId } })).toBe(0);

    const worker = app.get(RunWorker);
    const unfinished = () => prisma.analysisRun.count({ where: { userId, status: { in: ['queued', 'running'] } } });
    await Promise.all(DEMO_SAMPLES.map(() => worker.runNext()));
    while ((await unfinished()) > 0) {
      if (!(await worker.runNext())) await new Promise((r) => setTimeout(r, 1000));
    }
    const done = await prisma.analysisRun.findMany({ where: { userId }, include: { cells: { take: 1, where: { score: { not: null } } } } });
    for (const run of done) {
      expect([run.status, run.errorMessage]).toEqual(['done', null]);
      expect(run.cells[0].residents).toEqual(expect.any(Number));
      expect(run.cells[0].commercialPlaces).toEqual(expect.any(Number));
    }
    await prisma.$transaction((tx) => pool.erase(tx, userId));
    expect(await prisma.analysisRun.count({ where: { userId } })).toBe(0);
  }, 180_000);

  it('takes the session length in minutes when DEMO_SESSION_MINUTES is set', async () => {
    process.env.DEMO_SESSION_MINUTES = '30';
    try {
      const claim = await api().post('/auth/demo').send({ account: 'demo02' }).expect(200);
      expect(claim.headers['set-cookie'][0]).toMatch(/Max-Age=1800/);
    } finally {
      delete process.env.DEMO_SESSION_MINUTES;
    }
  });
});
