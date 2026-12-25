import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { RunCellsView } from '@where2open/contracts';
import { validateWeights, weightsFromWishes, type Weights } from '@where2open/scoring';
import request from 'supertest';
import { AppModule } from '../app.module.js';
import { ApiExceptionFilter } from '../common/api-exception.filter.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { RunWorker } from './run-worker.service.js';

process.env.WARMUP = 'false';
process.env.RATE_LIMIT_ENABLED = 'false';
process.env.RUN_WORKER_ENABLED = 'false';

const PASSWORD = 'correct horse battery';
const stamp = Date.now();
const address = `it-wishes-${stamp}@where2open.test`;
const WISHES = ['roads', 'busy'];

describe('"what matters most" ticks saved with a run (D-70 P4)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let worker: RunWorker;
  let cookie = '';
  let userId = '';
  let district = '';
  let preset: Weights;
  const api = () => request(app.getHttpServer());

  async function finishedRun(name: string, wishes?: string[]): Promise<{ id: string; cells: RunCellsView }> {
    const created = await api().post('/analysis-runs').set('Cookie', cookie).send({ name, businessTypeId: 'specialty-cafe' }).expect(201);
    const preferences = { radiusM: 1000, ...(wishes ? { wishes } : {}) };
    await api()
      .patch(`/analysis-runs/${created.body.id}`)
      .set('Cookie', cookie)
      .send({ step: 6, inputs: { targetCustomers: ['students'], area: { city: 'phnom-penh', districtId: district }, preferences } })
      .expect(200);
    await api().post(`/analysis-runs/${created.body.id}/generate`).set('Cookie', cookie).expect(202);
    await worker.runNext();
    const cells = (await api().get(`/analysis-runs/${created.body.id}/cells`).set('Cookie', cookie).expect(200)).body as RunCellsView;
    return { id: created.body.id, cells };
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalFilters(new ApiExceptionFilter());
    await app.init();
    prisma = app.get(PrismaService);
    worker = app.get(RunWorker);
    await api().post('/auth/register').send({ fullName: 'Wishes', email: address, password: PASSWORD, acceptTerms: true }).expect(202);
    const inbox = await api().get('/dev/inbox').query({ email: address }).expect(200);
    await api().post('/auth/verify-email').send({ token: new URL(inbox.body.items[0].link).searchParams.get('token') }).expect(200);
    const login = await api().post('/auth/login').send({ email: address, password: PASSWORD }).expect(200);
    cookie = (login.headers['set-cookie'] as unknown as string[])[0].split(';')[0];
    userId = login.body.user.id;
    district = (await api().get('/areas').expect(200)).body.districts.find((d: { name: string }) => d.name === 'Chamkar Mon').id;
    const types = (await api().get('/business-types').expect(200)).body.items as Array<{ id: string; weights: Weights }>;
    preset = types.find((t) => t.id === 'specialty-cafe')!.weights;
  }, 120_000);

  afterAll(async () => {
    const runs = await prisma.analysisRun.findMany({ where: { userId }, select: { id: true, discoverySearchId: true } });
    await prisma.locationAnalysis.deleteMany({ where: { analysisRunId: { in: runs.map((r) => r.id) } } });
    await prisma.candidateLocation.deleteMany({ where: { discoverySearchId: { in: runs.map((r) => r.discoverySearchId).filter((s): s is string => !!s) } } });
    await prisma.discoverySearch.deleteMany({ where: { userId } });
    await prisma.researchProject.deleteMany({ where: { userId } });
    await prisma.analysisRun.deleteMany({ where: { userId } });
    await prisma.businessProfile.deleteMany({ where: { userId } });
    await prisma.subscriptionEvent.deleteMany({ where: { userId } });
    await prisma.user.deleteMany({ where: { email: address } });
    await prisma.devMail.deleteMany({ where: { toEmail: address } });
    await app.close();
  });

  it('refuses ticks that are unknown or repeated, before anything is saved', async () => {
    const created = await api().post('/analysis-runs').set('Cookie', cookie).send({ name: 'Bad ticks', businessTypeId: 'specialty-cafe' }).expect(201);
    for (const wishes of [['nonsense'], ['roads', 'roads'], ['people', 'dense', 'busy', 'room', 'roads', 'roads']]) {
      await api().patch(`/analysis-runs/${created.body.id}`).set('Cookie', cookie).send({ inputs: { preferences: { wishes } } }).expect(422);
    }
    await api().patch(`/analysis-runs/${created.body.id}`).set('Cookie', cookie).send({ inputs: { preferences: { wishes: WISHES } } }).expect(200);
  });

  it('keeps the usual weights without ticks, and raises the ticked factors with them, on identical factor scores', async () => {
    const plain = await finishedRun('No ticks');
    const ticked = await finishedRun('With ticks', WISHES);

    expect(plain.cells.weights).toEqual(preset);
    const expected = weightsFromWishes(preset, WISHES);
    expect(ticked.cells.weights).toEqual(expected);
    expect(validateWeights(ticked.cells.weights)).toEqual([]);
    expect(expected.accessibility).toBeGreaterThan(preset.accessibility);
    expect(expected.facilities).toBeGreaterThan(preset.facilities);

    expect(ticked.cells.cells.length).toBe(plain.cells.cells.length);
    const factorColumns = (r: RunCellsView['cells'][number]) => r.slice(0, 8);
    for (let i = 0; i < plain.cells.cells.length; i += Math.max(1, Math.floor(plain.cells.cells.length / 40))) {
      expect(factorColumns(ticked.cells.cells[i])).toEqual(factorColumns(plain.cells.cells[i]));
    }

    const view = (await api().get(`/analysis-runs/${ticked.id}`).set('Cookie', cookie).expect(200)).body;
    expect(view.summary.weights).toEqual(expected);
    const plainView = (await api().get(`/analysis-runs/${plain.id}`).set('Cookie', cookie).expect(200)).body;
    expect(plainView.summary.weights).toEqual(preset);
  }, 300_000);
});
