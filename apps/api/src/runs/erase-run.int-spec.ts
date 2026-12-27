import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../app.module.js';
import { ApiExceptionFilter } from '../common/api-exception.filter.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { signIn, type TestSession } from '../testing/session.js';
import { RunWorker } from './run-worker.service.js';

process.env.WARMUP = 'false';
process.env.RATE_LIMIT_ENABLED = 'false';
process.env.RUN_WORKER_ENABLED = 'false';

describe('permanent delete', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let owner: TestSession;
  const api = () => request(app.getHttpServer());

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalFilters(new ApiExceptionFilter());
    await app.init();
    prisma = app.get(PrismaService);
    owner = await signIn(prisma);
  }, 180_000);

  afterAll(async () => {
    await app.close();
  });

  it('removes the run and everything made from it, and keeps the quota unit used', async () => {
    const district = await prisma.geographicArea.findFirstOrThrow({ where: { name: 'Boeng Keng Kang' }, orderBy: { createdAt: 'desc' } });
    const run = await api().post('/analysis-runs').set('Cookie', owner.cookie).send({ businessTypeId: 'specialty-cafe' }).expect(201);
    const id = run.body.id as string;
    await api()
      .patch(`/analysis-runs/${id}`)
      .set('Cookie', owner.cookie)
      .send({ step: 6, inputs: { targetCustomers: ['students'], area: { city: 'phnom-penh', districtId: district.id } } })
      .expect(200);
    await api().post(`/analysis-runs/${id}/generate`).set('Cookie', owner.cookie).expect(202);
    await app.get(RunWorker).runNext();

    const results = await api().get(`/analysis-runs/${id}/results`).set('Cookie', owner.cookie).expect(200);
    const sites = results.body.sites.map((s: { analysisId: string }) => s.analysisId) as string[];
    await api().post(`/analysis-runs/${id}/reports`).set('Cookie', owner.cookie).expect(201);
    await api().post('/me/comparisons').set('Cookie', owner.cookie).send({ analysisIds: sites.slice(0, 2) }).expect(201);
    await api().put(`/analyses/${sites[0]}/save`).set('Cookie', owner.cookie).send({ note: 'keep' }).expect(200);
    const { discoverySearchId } = await prisma.analysisRun.findUniqueOrThrow({ where: { id } });

    await api().delete(`/analysis-runs/${id}/permanent`).set('Cookie', owner.cookie).expect(204);

    const userId = owner.userId;
    expect(await prisma.analysisRun.count({ where: { id } })).toBe(0);
    expect(await prisma.runCell.count({ where: { runId: id } })).toBe(0);
    expect(await prisma.report.count({ where: { userId } })).toBe(0);
    expect(await prisma.locationComparison.count({ where: { userId } })).toBe(0);
    expect(await prisma.locationAnalysis.count({ where: { id: { in: sites } } })).toBe(0);
    expect(await prisma.candidateLocation.count({ where: { discoverySearchId: discoverySearchId! } })).toBe(0);
    expect(await prisma.discoverySearch.count({ where: { id: discoverySearchId! } })).toBe(0);
    expect(await prisma.usageRecord.count({ where: { userId, status: 'committed' } })).toBe(1);
  }, 240_000);
});
