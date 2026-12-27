import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../app.module.js';
import { ApiExceptionFilter } from '../common/api-exception.filter.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { RunWorker } from './run-worker.service.js';

process.env.WARMUP = 'false';
process.env.RATE_LIMIT_ENABLED = 'false';
process.env.RUN_WORKER_ENABLED = 'false';

const PASSWORD = 'correct horse battery';
const run = Date.now();
const email = (name: string) => `it-cmp-${name}-${run}@where2open.test`;
const names = ['a', 'b'];

describe('comparing sites, saved sites and the advisor for a signed-in user', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let runId: string;
  let sites: string[];
  const cookies: Record<string, string> = {};
  const ids: Record<string, string> = {};
  const api = () => request(app.getHttpServer());

  async function signUp(name: string) {
    const address = email(name);
    await api().post('/auth/register').send({ fullName: `Cmp ${name}`, email: address, password: PASSWORD, acceptTerms: true }).expect(202);
    const inbox = await api().get('/dev/inbox').query({ email: address }).expect(200);
    await api().post('/auth/verify-email').send({ token: new URL(inbox.body.items[0].link).searchParams.get('token') }).expect(200);
    const login = await api().post('/auth/login').send({ email: address, password: PASSWORD }).expect(200);
    cookies[name] = (login.headers['set-cookie'] as unknown as string[])[0].split(';')[0];
    ids[name] = login.body.user.id;
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalFilters(new ApiExceptionFilter());
    await app.init();
    prisma = app.get(PrismaService);
    for (const name of names) await signUp(name);
    const areas = (await api().get('/areas').expect(200)).body;
    const district = areas.districts.find((d: { name: string }) => d.name === 'Chamkar Mon').id;
    const created = await api().post('/analysis-runs').set('Cookie', cookies.a).send({ name: 'Compare run', businessTypeId: 'specialty-cafe' }).expect(201);
    runId = created.body.id;
    await api()
      .patch(`/analysis-runs/${runId}`)
      .set('Cookie', cookies.a)
      .send({ step: 6, inputs: { targetCustomers: ['students'], area: { city: 'phnom-penh', districtId: district }, preferences: { radiusM: 1000 } } })
      .expect(200);
    await api().post(`/analysis-runs/${runId}/generate`).set('Cookie', cookies.a).expect(202);
    await app.get(RunWorker).runNext();
    const results = (await api().get(`/analysis-runs/${runId}/results`).set('Cookie', cookies.a).expect(200)).body;
    sites = results.sites.map((s: { analysisId: string }) => s.analysisId);
    expect(sites.length).toBeGreaterThanOrEqual(3);
  }, 240_000);

  afterAll(async () => {
    const userIds = Object.values(ids);
    const runs = await prisma.analysisRun.findMany({ where: { userId: { in: userIds } }, select: { id: true, discoverySearchId: true } });
    await prisma.locationComparison.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.savedLocation.deleteMany({ where: { locationAnalysis: { analysisRunId: { in: runs.map((r) => r.id) } } } });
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

  it('compares two or three of the user\'s own sites without saving', async () => {
    const before = await prisma.locationComparison.count({ where: { userId: ids.a } });
    const two = await api().post('/me/comparisons/preview').set('Cookie', cookies.a).send({ analysisIds: sites.slice(0, 2) }).expect(200);
    expect(two.body.items).toHaveLength(2);
    expect(two.body.leaderAnalysisId).toBeTruthy();
    const three = await api().post('/me/comparisons/preview').set('Cookie', cookies.a).send({ analysisIds: sites.slice(0, 3) }).expect(200);
    expect(three.body.items).toHaveLength(3);
    expect(await prisma.locationComparison.count({ where: { userId: ids.a } })).toBe(before);

    await api().post('/me/comparisons/preview').set('Cookie', cookies.a).send({ analysisIds: sites.slice(0, 1) }).expect(422);
    await api().post('/me/comparisons/preview').set('Cookie', cookies.a).send({ analysisIds: [sites[0], sites[0]] }).expect(422);
    await api().post('/me/comparisons/preview').set('Cookie', cookies.a).send({ analysisIds: [...sites.slice(0, 3), ...[2, 3, 4].map((n) => `5f2b8c1e-5d4a-4e7b-9a6c-1b2c3d4e5f6${n}`)] }).expect(403);
    await api().post('/me/comparisons/preview').set('Cookie', cookies.b).send({ analysisIds: sites.slice(0, 2) }).expect(404);
    await api().post('/me/comparisons/preview').send({ analysisIds: sites.slice(0, 2) }).expect(401);
  });

  let saved: string;

  it('saves a comparison with a preferred site, lists it, edits it and removes it', async () => {
    await api().post('/me/comparisons').set('Cookie', cookies.a).send({ analysisIds: sites.slice(0, 2), preferredAnalysisId: sites[2] }).expect(422);
    const created = await api().post('/me/comparisons').set('Cookie', cookies.a).send({ analysisIds: sites.slice(0, 3), name: 'Shortlist', preferredAnalysisId: sites[1] }).expect(201);
    saved = created.body.id;
    expect(created.body).toMatchObject({ name: 'Shortlist', preferredAnalysisId: sites[1] });

    const list = (await api().get('/me/comparisons').set('Cookie', cookies.a).expect(200)).body.items;
    expect(list[0]).toMatchObject({ id: saved, name: 'Shortlist', preferredAnalysisId: sites[1], siteCount: 3 });
    expect(list[0].scores).toHaveLength(3);
    expect((await api().get('/me/comparisons').set('Cookie', cookies.b).expect(200)).body.items).toEqual([]);

    expect((await api().get(`/me/comparisons/${saved}`).set('Cookie', cookies.a).expect(200)).body.items).toHaveLength(3);
    await api().get(`/me/comparisons/${saved}`).set('Cookie', cookies.b).expect(404);

    const renamed = await api().put(`/me/comparisons/${saved}`).set('Cookie', cookies.a).send({ name: 'Final three', preferredAnalysisId: sites[2] }).expect(200);
    expect(renamed.body).toMatchObject({ name: 'Final three', preferredAnalysisId: sites[2] });
    await api().put(`/me/comparisons/${saved}`).set('Cookie', cookies.a).send({ preferredAnalysisId: '5f2b8c1e-5d4a-4e7b-9a6c-1b2c3d4e5f62' }).expect(422);
    await api().put(`/me/comparisons/${saved}`).set('Cookie', cookies.a).send({}).expect(422);
    await api().put(`/me/comparisons/${saved}`).set('Cookie', cookies.b).send({ name: 'Mine now' }).expect(404);
    expect((await api().put(`/me/comparisons/${saved}`).set('Cookie', cookies.a).send({ preferredAnalysisId: null }).expect(200)).body.preferredAnalysisId).toBeNull();
    expect((await api().get('/me/comparisons').set('Cookie', cookies.a)).body.items[0].name).toBe('Final three');
  });

  it('keeps saved comparisons and run analyses out of the public guest routes', async () => {
    await api().get(`/comparisons/${saved}`).expect(404);
    await api().post('/comparisons').set('Cookie', cookies.a).send({ analysisIds: sites.slice(0, 2) }).expect(404);
    await api().post('/ai/explain').set('Cookie', cookies.a).send({ analysisIds: [sites[0]], question: 'Why?' }).expect(404);
  });

  it('removes a comparison once, for its owner only', async () => {
    await api().delete(`/me/comparisons/${saved}`).set('Cookie', cookies.b).expect(404);
    await api().delete(`/me/comparisons/${saved}`).set('Cookie', cookies.a).expect(204);
    await api().get(`/me/comparisons/${saved}`).set('Cookie', cookies.a).expect(404);
    await api().delete(`/me/comparisons/${saved}`).set('Cookie', cookies.a).expect(404);
  });

  it('lists saved sites with their notes, newest first, for the owner only', async () => {
    await api().put(`/analyses/${sites[0]}/save`).set('Cookie', cookies.a).send({ note: 'First pick' }).expect(200);
    await api().put(`/analyses/${sites[1]}/save`).set('Cookie', cookies.a).send({ note: 'Second pick' }).expect(200);
    const items = (await api().get('/me/saved').set('Cookie', cookies.a).expect(200)).body.items;
    expect(items.map((i: { analysisId: string }) => i.analysisId)).toEqual([sites[1], sites[0]]);
    expect(items[0]).toMatchObject({ note: 'Second pick', runId, runName: 'Compare run', businessType: 'Specialty Café' });
    expect(items[0].score).toBeGreaterThan(0);
    expect((await api().get('/me/saved').set('Cookie', cookies.b).expect(200)).body.items).toEqual([]);
    await api().get('/me/saved').expect(401);
    await api().delete(`/analyses/${sites[1]}/save`).set('Cookie', cookies.a).expect(204);
    expect((await api().get('/me/saved').set('Cookie', cookies.a)).body.items).toHaveLength(1);
  });

  it('answers from the user\'s own stored numbers and says when the data cannot answer', async () => {
    const ask = (user: string, body: object) => api().post('/me/advisor').set('Cookie', cookies[user]).send(body);
    const why = (await ask('a', { analysisIds: [sites[0]], runId, question: 'Why does this site score as it does?' }).expect(200)).body;
    expect(why.intent).toBe('explain');
    expect(why.citedFields.length).toBeGreaterThan(0);
    expect(why.provider).toBe('rules');

    const how = (await ask('a', { analysisIds: [sites[0]], runId, question: 'How many sites were checked?' }).expect(200)).body;
    expect(how.intent).toBe('run_info');
    const summary = (await api().get(`/analysis-runs/${runId}`).set('Cookie', cookies.a)).body.summary;
    expect(how.answer).toContain(summary.cells.kept.toLocaleString('en-US'));

    const money = (await ask('a', { analysisIds: [sites[0]], runId, question: 'What rent should I expect?' }).expect(200)).body;
    expect(money.answer.startsWith('This information is not available in the current dataset.')).toBe(true);

    expect((await ask('a', { analysisIds: sites.slice(0, 2), question: 'Which site is better?' }).expect(200)).body.intent).toBe('compare');

    await ask('b', { analysisIds: [sites[0]], question: 'Why?' }).expect(404);
    await ask('b', { analysisIds: [sites[0]], runId, question: 'Why?' }).expect(404);
    await ask('a', { analysisIds: [], question: 'Why?' }).expect(422);
    await api().post('/me/advisor').send({ analysisIds: [sites[0]], question: 'Why?' }).expect(401);
  });
});
