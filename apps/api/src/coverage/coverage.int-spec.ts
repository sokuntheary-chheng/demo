import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../app.module.js';
import { CandidatesRepository } from '../candidates/candidates.repository.js';
import { ApiExceptionFilter } from '../common/api-exception.filter.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { DatasetRepository } from '../spatial/dataset.repository.js';
import { DATASET } from '../spatial/datasets.js';

process.env.WARMUP = 'false';
process.env.RATE_LIMIT_ENABLED = 'false';

const PASSWORD = 'correct horse battery';
const run = Date.now();
const email = (name: string) => `it-cov-${name}-${run}@where2open.test`;
const emails = ['a', 'b'].map(email);

describe('coverage, candidate grid and waitlist', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const cookies: Record<string, string> = {};
  const ids: Record<string, string> = {};
  let districts: Array<{ id: string; name: string }> = [];

  const api = () => request(app.getHttpServer());

  async function signUp(name: string) {
    const address = email(name);
    await api().post('/auth/register').send({ fullName: `Cov ${name}`, email: address, password: PASSWORD, acceptTerms: true }).expect(202);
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
    for (const name of ['a', 'b']) await signUp(name);
    districts = (await api().get('/areas').expect(200)).body.districts;
  }, 120_000);

  afterAll(async () => {
    const userIds = Object.values(ids);
    await prisma.subscriptionEvent.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { email: { in: emails } } });
    await prisma.devMail.deleteMany({ where: { toEmail: { in: emails } } });
    await app.close();
  });

  it('lists the cities that are coming later', async () => {
    const res = await api().get('/areas').expect(200);
    expect(res.body.comingSoon.map((c: { code: string }) => c.code)).toEqual(['siem-reap', 'battambang', 'sihanoukville']);
  });

  it('needs a session', async () => {
    await api().get('/coverage').expect(401);
    await api().get('/candidates/preview').expect(401);
    await api().get('/me/waitlist').expect(401);
  });

  it('reports city coverage from real counts, with the licences and dates', async () => {
    const res = await api().get('/coverage').query({ businessTypeId: 'specialty-cafe' }).set('Cookie', cookies.a).expect(200);
    expect(res.body.area).toMatchObject({ id: null, name: 'Phnom Penh' });
    expect(res.body.area.areaKm2).toBeGreaterThan(300);
    const byKey = Object.fromEntries(res.body.datasets.map((d: { key: string }) => [d.key, d]));
    expect(byKey.places.count).toBeGreaterThan(1000);
    expect(byKey.roads.count).toBeGreaterThan(100);
    expect(byKey.population.count).toBeGreaterThan(500_000);
    expect(byKey.water.count).toBeGreaterThan(0);
    expect(byKey.competitors.count).toBeGreaterThan(20);
    expect(byKey.places.licence).toBe('ODbL 1.0');
    expect(byKey.population.licence).toBe('CC BY 4.0');
    expect(byKey.places.retrievedAt).toMatch(/^2026-/);
    expect(['high', 'medium']).toContain(res.body.level);
    expect(res.body.notes).toContain('major_roads_only');
  });

  it('narrows to one district and rejects bad input', async () => {
    const city = (await api().get('/coverage').set('Cookie', cookies.a).expect(200)).body;
    const district = districts[0];
    const one = await api().get('/coverage').query({ districtId: district.id }).set('Cookie', cookies.a).expect(200);
    expect(one.body.area.name).toBe(district.name);
    expect(one.body.area.areaKm2).toBeLessThan(city.area.areaKm2);
    const places = (r: { body: { datasets: Array<{ key: string; count: number }> } }) => r.body.datasets.find((d) => d.key === 'places')!.count;
    expect(places(one)).toBeLessThan(places({ body: city }));

    await api().get('/coverage').query({ districtId: '00000000-0000-4000-8000-000000000000' }).set('Cookie', cookies.a).expect(404);
    await api().get('/coverage').query({ districtId: 'nope' }).set('Cookie', cookies.a).expect(422);
    await api().get('/coverage').query({ businessTypeId: 'no-such-type' }).set('Cookie', cookies.a).expect(404);
  });

  it('builds the candidate grid and accounts for every removed cell', async () => {
    const res = await api().get('/candidates/preview').set('Cookie', cookies.a).expect(200);
    const { total, water, noRoad, kept, cellM, accessM, waterChecked } = res.body;
    expect(cellM).toBe(250);
    expect(accessM).toBe(300);
    expect(waterChecked).toBe(true);
    expect(total).toBeGreaterThan(5000);
    expect(water + noRoad + kept).toBe(total);
    expect(water).toBeGreaterThan(0);
    expect(kept).toBeGreaterThan(500);

    const one = await api().get('/candidates/preview').query({ districtId: districts[0].id }).set('Cookie', cookies.a).expect(200);
    expect(one.body.total).toBeLessThan(total);
    await api().get('/candidates/preview').query({ cellM: 50 }).set('Cookie', cookies.a).expect(422);
    await api().get('/candidates/preview').query({ cellM: 5000 }).set('Cookie', cookies.a).expect(422);
  });

  it('really drops cells on water: the same grid without the water layer keeps more', async () => {
    const repo = app.get(CandidatesRepository);
    const current = await app.get(DatasetRepository).current();
    const options = { cellM: 250, accessM: 300, roadsVersion: current.get(DATASET.roads)!.id, waterVersion: current.get(DATASET.water)!.id };
    const withWater = await repo.counts(options);
    const without = await repo.counts({ ...options, waterVersion: null });
    expect(without.total).toBe(withWater.total);
    expect(without.water).toBe(0);
    expect(without.kept + without.noRoad).toBe(without.total);
    expect(withWater.kept).toBeLessThan(without.kept);
  });

  it('returns cell centres inside the city for the run', async () => {
    const current = await app.get(DatasetRepository).current();
    const cells = await app.get(CandidatesRepository).cells({
      cellM: 500, accessM: 300, roadsVersion: current.get(DATASET.roads)!.id, waterVersion: current.get(DATASET.water)!.id,
      selection: { districtIds: [districts.find((d) => d.name === 'Daun Penh')!.id], sangkatPcodes: [] },
    });
    expect(cells.length).toBeGreaterThan(5);
    for (const c of cells) {
      expect(c.lng).toBeGreaterThan(104.8);
      expect(c.lng).toBeLessThan(105.0);
      expect(c.lat).toBeGreaterThan(11.5);
      expect(c.lat).toBeLessThan(11.65);
    }
  });

  it('keeps each user\'s waitlist to themselves and ignores repeats', async () => {
    await api().post('/me/waitlist').set('Cookie', cookies.a).send({ cityCode: 'paris' }).expect(422);
    await api().post('/me/waitlist').set('Cookie', cookies.a).send({ cityCode: 'siem-reap' }).expect(201);
    const again = await api().post('/me/waitlist').set('Cookie', cookies.a).send({ cityCode: 'siem-reap' }).expect(201);
    expect(again.body.cityCodes).toEqual(['siem-reap']);
    expect((await api().get('/me/waitlist').set('Cookie', cookies.b).expect(200)).body.cityCodes).toEqual([]);
    await api().delete('/me/waitlist/siem-reap').set('Cookie', cookies.a).expect(204);
    expect((await api().get('/me/waitlist').set('Cookie', cookies.a).expect(200)).body.cityCodes).toEqual([]);
    await api().delete('/me/waitlist/paris').set('Cookie', cookies.a).expect(404);
  });
});
