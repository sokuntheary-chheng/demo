import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../app.module.js';
import { EntitlementService } from '../billing/entitlement.service.js';
import { distanceM } from '../candidates/spacing.js';
import { ApiExceptionFilter } from '../common/api-exception.filter.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { RunWorker } from './run-worker.service.js';

process.env.WARMUP = 'false';
process.env.RATE_LIMIT_ENABLED = 'false';
process.env.RUN_WORKER_ENABLED = 'false';

const PASSWORD = 'correct horse battery';
const run = Date.now();
const email = (name: string) => `it-dash-${name}-${run}@where2open.test`;
const names = ['a', 'b', 'c'];
const BKK1 = { lng: 104.9255, lat: 11.5528 };

describe('dashboard actions and evaluating an existing location', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let worker: RunWorker;
  let entitlements: EntitlementService;
  let bkk: string;
  const cookies: Record<string, string> = {};
  const ids: Record<string, string> = {};
  const api = () => request(app.getHttpServer());

  async function signUp(name: string) {
    const address = email(name);
    await api().post('/auth/register').send({ fullName: `Dash ${name}`, email: address, password: PASSWORD, acceptTerms: true }).expect(202);
    const inbox = await api().get('/dev/inbox').query({ email: address }).expect(200);
    await api().post('/auth/verify-email').send({ token: new URL(inbox.body.items[0].link).searchParams.get('token') }).expect(200);
    const login = await api().post('/auth/login').send({ email: address, password: PASSWORD }).expect(200);
    cookies[name] = (login.headers['set-cookie'] as unknown as string[])[0].split(';')[0];
    ids[name] = login.body.user.id;
  }

  async function makeRun(user: string, name: string, patch: { status?: string; bestScore?: number } = {}): Promise<string> {
    const created = await api().post('/analysis-runs').set('Cookie', cookies[user]).send({ name, businessTypeId: 'specialty-cafe' }).expect(201);
    await api()
      .patch(`/analysis-runs/${created.body.id}`)
      .set('Cookie', cookies[user])
      .send({ step: 6, inputs: { targetCustomers: ['students'], area: { city: 'phnom-penh', districtId: bkk }, preferences: { radiusM: 1000 } } })
      .expect(200);
    if (patch.status) {
      await prisma.analysisRun.update({ where: { id: created.body.id }, data: { status: patch.status as 'done', bestScore: patch.bestScore ?? null } });
    }
    return created.body.id as string;
  }

  const list = async (user: string, query: Record<string, string> = {}) =>
    (await api().get('/analysis-runs').query(query).set('Cookie', cookies[user]).expect(200)).body.items as Array<{ id: string; name: string; status: string }>;
  const used = async (user: string) => (await api().get('/me/subscription').set('Cookie', cookies[user]).expect(200)).body.usage.used as number;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalFilters(new ApiExceptionFilter());
    await app.init();
    prisma = app.get(PrismaService);
    worker = app.get(RunWorker);
    entitlements = app.get(EntitlementService);
    for (const name of names) await signUp(name);
    bkk = (await api().get('/areas').expect(200)).body.districts.find((d: { name: string }) => d.name === 'Boeng Keng Kang').id;
  }, 120_000);

  afterAll(async () => {
    const userIds = Object.values(ids);
    const runs = await prisma.analysisRun.findMany({ where: { userId: { in: userIds } }, select: { id: true, discoverySearchId: true } });
    await prisma.locationAnalysis.deleteMany({ where: { analysisRunId: { in: runs.map((r) => r.id) } } });
    await prisma.candidateLocation.deleteMany({ where: { discoverySearchId: { in: runs.map((r) => r.discoverySearchId).filter((s): s is string => !!s) } } });
    await prisma.discoverySearch.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.researchProject.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.analysisRun.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.businessProfile.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.subscriptionEvent.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { email: { in: names.map(email) } } });
    await prisma.devMail.deleteMany({ where: { toEmail: { in: names.map(email) } } });
    await app.close();
  });

  let alpha: string;
  let bravo: string;

  it('searches, filters and sorts the list and counts by status', async () => {
    alpha = await makeRun('a', 'Alpha cafe', { status: 'done', bestScore: 80 });
    bravo = await makeRun('a', 'Bravo cafe', { status: 'failed' });
    await makeRun('a', 'Charlie cafe', { status: 'done', bestScore: 91 });
    await makeRun('a', 'Delta draft');

    expect((await list('a')).map((r) => r.name).sort()).toEqual(['Alpha cafe', 'Bravo cafe', 'Charlie cafe', 'Delta draft']);
    expect((await list('a', { status: 'done' })).map((r) => r.name).sort()).toEqual(['Alpha cafe', 'Charlie cafe']);
    expect((await list('a', { q: 'ALP' })).map((r) => r.name)).toEqual(['Alpha cafe']);
    expect((await list('a', { sort: 'name' })).map((r) => r.name)).toEqual(['Alpha cafe', 'Bravo cafe', 'Charlie cafe', 'Delta draft']);
    expect((await list('a', { sort: 'score', status: 'done' })).map((r) => r.name)).toEqual(['Charlie cafe', 'Alpha cafe']);
    expect(await list('a', { businessTypeId: 'specialty-cafe' })).toHaveLength(4);
    expect(await list('a', { businessTypeId: 'pharmacy' })).toHaveLength(0);
    expect(await list('b')).toEqual([]);

    const summary = (await api().get('/analysis-runs/summary').set('Cookie', cookies.a).expect(200)).body;
    expect(summary.total).toBe(4);
    expect(summary.byStatus).toMatchObject({ done: 2, failed: 1, draft: 1, running: 0, archived: 0 });
    await api().get('/analysis-runs/summary').expect(401);
  });

  it('archives and restores only what is finished, and only for the owner', async () => {
    const archived = await api().post(`/analysis-runs/${alpha}/archive`).set('Cookie', cookies.a).expect(200);
    expect(archived.body.status).toBe('archived');
    expect((await list('a')).map((r) => r.id)).not.toContain(alpha);
    expect((await list('a', { status: 'archived' })).map((r) => r.id)).toEqual([alpha]);
    const summary = (await api().get('/analysis-runs/summary').set('Cookie', cookies.a)).body;
    expect(summary.byStatus.archived).toBe(1);
    expect(summary.total).toBe(3);

    await api().post(`/analysis-runs/${alpha}/restore`).set('Cookie', cookies.b).expect(404);
    const restored = await api().post(`/analysis-runs/${alpha}/restore`).set('Cookie', cookies.a).expect(200);
    expect(restored.body.status).toBe('done');
    expect(restored.body.summary.archivedFrom).toBeUndefined();
    await api().post(`/analysis-runs/${alpha}/restore`).set('Cookie', cookies.a).expect(409);

    const draft = (await list('a')).find((r) => r.status === 'draft')!;
    await api().post(`/analysis-runs/${draft.id}/archive`).set('Cookie', cookies.a).expect(409);
    await api().post(`/analysis-runs/${bravo}/archive`).set('Cookie', cookies.b).expect(404);
    const failed = await api().post(`/analysis-runs/${bravo}/archive`).set('Cookie', cookies.a).expect(200);
    expect(failed.body.status).toBe('archived');
    expect((await api().post(`/analysis-runs/${bravo}/restore`).set('Cookie', cookies.a).expect(200)).body.status).toBe('failed');
  });

  it('runs a finished analysis again as a new run, and leaves nothing behind when the quota is gone', async () => {
    const before = await used('a');
    const again = await api().post(`/analysis-runs/${alpha}/rerun`).set('Cookie', cookies.a).expect(202);
    expect(again.body).toMatchObject({ status: 'queued', name: 'Alpha cafe' });
    expect(again.body.id).not.toBe(alpha);
    expect(again.body.inputs.area.districtId).toBe(bkk);
    expect(await used('a')).toBe(before + 1);
    expect((await list('a', { status: 'done' })).map((r) => r.id)).toContain(alpha);
    await worker.runNext();
    expect((await api().get(`/analysis-runs/${again.body.id}`).set('Cookie', cookies.a)).body.status).toBe('done');

    await api().post(`/analysis-runs/${alpha}/rerun`).set('Cookie', cookies.b).expect(404);
    const draft = (await list('a')).find((r) => r.status === 'draft')!;
    await api().post(`/analysis-runs/${draft.id}/rerun`).set('Cookie', cookies.a).expect(409);

    const source = await makeRun('b', 'B source', { status: 'done', bestScore: 70 });
    const units: string[] = [];
    for (let i = 0; i < 5; i++) units.push(await entitlements.reserve(ids.b));
    const count = (await list('b')).length;
    const blocked = await api().post(`/analysis-runs/${source}/rerun`).set('Cookie', cookies.b).expect(403);
    expect(blocked.body.error.code).toBe('quota_exceeded');
    expect(await list('b')).toHaveLength(count);
    for (const unit of units) await entitlements.release(unit);
  }, 180_000);

  let evaluated: string;

  it('refuses a location outside the city and bad input, and charges nothing', async () => {
    const body = { name: 'My cafe', businessTypeId: 'specialty-cafe', ...BKK1, districtId: bkk };
    const before = await used('c');
    expect((await api().post('/analysis-runs/evaluate').set('Cookie', cookies.c).send({ ...body, lng: 100, lat: 10 }).expect(422)).body.error.code).toBe('outside_service_area');
    await api().post('/analysis-runs/evaluate').set('Cookie', cookies.c).send({ ...body, lat: 95 }).expect(422);
    await api().post('/analysis-runs/evaluate').set('Cookie', cookies.c).send({ ...body, name: ' ' }).expect(422);
    await api().post('/analysis-runs/evaluate').set('Cookie', cookies.c).send({ ...body, businessTypeId: 'nope' }).expect(404);
    await api().post('/analysis-runs/evaluate').send(body).expect(401);
    expect(await used('c')).toBe(before);
    expect(await list('c')).toEqual([]);
  });

  it('scores the existing location and finds alternatives, as one analysis', async () => {
    const queued = await api()
      .post('/analysis-runs/evaluate')
      .set('Cookie', cookies.c)
      .send({ name: 'My cafe at BKK1', businessTypeId: 'specialty-cafe', ...BKK1, radiusM: 1000, districtId: bkk })
      .expect(202);
    evaluated = queued.body.id;
    expect(queued.body).toMatchObject({ kind: 'evaluate', status: 'queued' });
    expect(await used('c')).toBe(1);
    const business = await prisma.businessProfile.findUniqueOrThrow({ where: { id: queued.body.businessId } });
    expect(business.locationPreferences).toMatchObject({ existing: BKK1 });

    await worker.runNext();
    const finished = (await api().get(`/analysis-runs/${evaluated}`).set('Cookie', cookies.c)).body;
    expect(finished.status).toBe('done');
    const results = (await api().get(`/analysis-runs/${evaluated}/results`).set('Cookie', cookies.c).expect(200)).body;

    const mine = results.existing;
    expect(mine).not.toBeNull();
    expect(mine.score).toBeGreaterThan(0);
    expect(mine.khan).toBe('Boeng Keng Kang');
    expect(mine.residents).toBeGreaterThan(10_000);
    expect(mine.competitors).toBeGreaterThan(0);
    expect(mine.competitorsPer10k).toBeCloseTo((mine.competitors / mine.residents) * 10_000, 0);
    expect(Array.isArray(mine.strengths)).toBe(true);
    expect(Array.isArray(mine.weaknesses)).toBe(true);
    expect(Math.abs(mine.lng - BKK1.lng)).toBeLessThan(0.0001);
    expect(finished.bestScore).toBe(mine.score);

    const sites = results.sites as Array<{ rank: number; lng: number; lat: number; score: number }>;
    expect(sites.length).toBeGreaterThan(0);
    expect(sites.every((s) => s.rank >= 1)).toBe(true);
    for (const s of sites) expect(distanceM(s, BKK1)).toBeGreaterThanOrEqual(500);
    expect(mine.betterAlternatives).toBe(sites.filter((s) => s.score > mine.score).length);
    expect(mine.bestAlternativeScore).toBe(Math.max(...sites.map((s) => s.score)));

    const detail = await api().get(`/analyses/${mine.analysisId}`).set('Cookie', cookies.c).expect(200);
    expect(detail.body.label).toBe('Your location');
    await api().get(`/analyses/${mine.analysisId}`).expect(404);
    await api().get(`/analysis-runs/${evaluated}/results`).set('Cookie', cookies.a).expect(404);
  }, 120_000);

  it('does not ask for customers when evaluating, and rerunning keeps the location', async () => {
    const again = await api().post(`/analysis-runs/${evaluated}/rerun`).set('Cookie', cookies.c).expect(202);
    expect(again.body.kind).toBe('evaluate');
    await worker.runNext();
    const results = (await api().get(`/analysis-runs/${again.body.id}/results`).set('Cookie', cookies.c).expect(200)).body;
    expect(Math.abs(results.existing.lat - BKK1.lat)).toBeLessThan(0.0001);
  }, 120_000);

  it('moves an analysis to the Trash, restores it, and deletes it permanently without removing the row', async () => {
    const id = await makeRun('a', 'Trash me', { status: 'done' });
    const trash = async (user: string) =>
      (await api().get('/analysis-runs/trash').set('Cookie', cookies[user]).expect(200)).body.items as Array<{ id: string }>;

    await api().delete(`/analysis-runs/${id}`).set('Cookie', cookies.a).expect(204);
    expect((await list('a')).map((r) => r.id)).not.toContain(id);
    expect((await trash('a')).map((r) => r.id)).toContain(id);
    expect((await trash('b')).map((r) => r.id)).not.toContain(id);
    await api().post(`/analysis-runs/${id}/untrash`).set('Cookie', cookies.b).expect(404);
    await api().delete(`/analysis-runs/${id}/permanent`).set('Cookie', cookies.b).expect(404);

    await api().post(`/analysis-runs/${id}/untrash`).set('Cookie', cookies.a).expect(200);
    expect((await list('a')).map((r) => r.id)).toContain(id);

    await api().delete(`/analysis-runs/${id}/permanent`).set('Cookie', cookies.a).expect(204);
    expect((await trash('a')).map((r) => r.id)).not.toContain(id);
    await api().post(`/analysis-runs/${id}/untrash`).set('Cookie', cookies.a).expect(404);
    const row = await prisma.analysisRun.findUnique({ where: { id } });
    expect(row?.deletedAt).not.toBeNull();
    expect(row?.purgedAt).not.toBeNull();
  });
});
