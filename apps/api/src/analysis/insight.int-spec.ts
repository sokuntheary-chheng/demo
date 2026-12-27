import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { SiteInsightView } from '@where2open/contracts';
import request from 'supertest';
import { readFileSync } from 'node:fs';
import { AppModule } from '../app.module.js';
import { ApiExceptionFilter } from '../common/api-exception.filter.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { signIn, type TestSession } from '../testing/session.js';

process.env.WARMUP = 'false';
process.env.RATE_LIMIT_ENABLED = 'false';

const root = new URL('../../../../', import.meta.url);
const sites = Object.fromEntries(
  (JSON.parse(readFileSync(new URL('packages/scoring/test/vectors/pop_multi.json', root), 'utf8')) as Array<{ id: string; lng: number; lat: number }>).map((s) => [s.id, s]),
);

const PASSWORD = 'correct horse battery';
const address = `it-insight-${Date.now()}@where2open.test`;
const ROAD_CLASSES = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary'];

describe('site insight: roads, competitors on roads and the sangkat, against PostGIS', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let cookie = '';
  let userId = '';
  let guest: TestSession;
  const created: string[] = [];
  const api = () => request(app.getHttpServer());

  async function analyse(id: string, radiusM = 1000) {
    const res = await api().post('/analyses').set('Cookie', guest.cookie).send({ lng: sites[id].lng, lat: sites[id].lat, radiusM, businessTypeId: 'specialty-cafe' }).expect(201);
    created.push(res.body.id);
    return res.body;
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalFilters(new ApiExceptionFilter());
    await app.init();
    prisma = app.get(PrismaService);
    guest = await signIn(prisma);
    await api().post('/auth/register').send({ fullName: 'Insight Tester', email: address, password: PASSWORD, acceptTerms: true }).expect(202);
    const inbox = await api().get('/dev/inbox').query({ email: address }).expect(200);
    await api().post('/auth/verify-email').send({ token: new URL(inbox.body.items[0].link).searchParams.get('token') }).expect(200);
    const login = await api().post('/auth/login').send({ email: address, password: PASSWORD }).expect(200);
    cookie = (login.headers['set-cookie'] as unknown as string[])[0].split(';')[0];
    userId = login.body.user.id;
  }, 120_000);

  afterAll(async () => {
    const rows = await prisma.locationAnalysis.findMany({ where: { id: { in: created } }, select: { candidateLocationId: true } });
    await prisma.locationAnalysis.deleteMany({ where: { id: { in: created } } });
    await prisma.candidateLocation.deleteMany({ where: { id: { in: rows.map((r) => r.candidateLocationId) } } });
    await prisma.subscriptionEvent.deleteMany({ where: { userId } });
    await prisma.user.deleteMany({ where: { email: address } });
    await prisma.devMail.deleteMany({ where: { toEmail: address } });
    await guest.remove();
    await app.close();
  });

  it('needs a session and a real analysis id', async () => {
    const a = await analyse('bkk1-st282');
    await api().get(`/analyses/${a.id}/insight`).expect(401);
    await api().get('/analyses/00000000-0000-4000-8000-000000000000/insight').set('Cookie', cookie).expect(404);
    await api().get('/analyses/not-an-id/insight').set('Cookie', cookie).expect(422);
  });

  it.each(['bkk1-st282', 'ttp-st155', 'sensok-st1003'])('gives the nearest road that the Accessibility factor used, for %s', async (id) => {
    const a = await analyse(id);
    const res = await api().get(`/analyses/${a.id}/insight`).set('Cookie', cookie).expect(200);
    const view: SiteInsightView = res.body;
    expect(view.road.searchRadiusM).toBe(500);
    const used = a.factors.accessibility.raw.roadM as number | null;
    if (used === null) {
      expect(view.road.distanceM).toBeNull();
      expect(view.road.roadClass).toBeNull();
    } else {
      expect(Math.abs((view.road.distanceM as number) - used)).toBeLessThanOrEqual(1);
      expect(ROAD_CLASSES).toContain(view.road.roadClass);
    }
  });

  it('gives a road fact for every competitor, in the same order and with the same distances', async () => {
    const a = await analyse('bkk1-st282', 2000);
    expect(a.context.competitors.length).toBeGreaterThan(0);
    const view: SiteInsightView = (await api().get(`/analyses/${a.id}/insight`).set('Cookie', cookie).expect(200)).body;
    expect(view.competitors).toHaveLength(a.context.competitors.length);
    view.competitors.forEach((c, i) => {
      expect(c.name).toBe(a.context.competitors[i].name);
      expect(c.distanceM).toBe(a.context.competitors[i].distanceM);
      if (c.road.distanceM === null) {
        expect(c.road.roadClass).toBeNull();
      } else {
        expect(c.road.distanceM).toBeLessThanOrEqual(500);
        expect(ROAD_CLASSES).toContain(c.road.roadClass);
      }
    });
    expect(view.competitors.some((c) => c.road.distanceM !== null)).toBe(true);
  });

  it('names the sangkat the site lies in, with the khan outline note, the signal and the sources', async () => {
    const a = await analyse('ttp-st155');
    const view: SiteInsightView = (await api().get(`/analyses/${a.id}/insight`).set('Cookie', cookie).expect(200)).body;
    const [expected] = await prisma.$queryRaw<Array<{ pcode: string }>>`
      SELECT pcode FROM sangkats
       WHERE ST_Covers(boundary, ST_SetSRID(ST_MakePoint(${a.location.lng}::float8, ${a.location.lat}::float8), 4326))`;
    expect(view.area).not.toBeNull();
    expect(view.area!.pcode).toBe(expected.pcode);
    expect(view.area!.population).toBeGreaterThan(0);
    expect(['High', 'Medium', 'Low']).toContain(view.area!.dataCoverage);
    expect(view.area!.khan.source).toMatch(/COD-AB/);
    expect(view.area!.khan.note).toMatch(/OpenStreetMap/);
    expect(view.area!.signalFor).toBe(a.businessType.name);
    expect(view.area!.signal).not.toBeNull();
    if (view.area!.dataCoverage === 'Low') expect(view.area!.signal!.level).toBe('insufficient_coverage');
    expect(view.area!.attribution).toMatch(/CC BY-IGO/);
    expect(view.area!.attribution).toMatch(/WorldPop/);
    expect(view.area!.notes.join(' ')).toMatch(/model estimate/i);
    expect(view.area!.provenance.map((p) => p.dataset)).toContain('sangkat_boundaries');
  });

  it('does not change the stored analysis or its score', async () => {
    const a = await analyse('sensok-st1003');
    await api().get(`/analyses/${a.id}/insight`).set('Cookie', cookie).expect(200);
    const again = (await api().get(`/analyses/${a.id}`).expect(200)).body;
    expect(again.total).toBe(a.total);
    expect(again.factors).toEqual(a.factors);
    expect(again.context).toEqual(a.context);
    expect(Object.keys(again)).not.toContain('sangkat');
  });
});
