import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../app.module.js';
import { CandidatesService } from '../candidates/candidates.service.js';
import { ApiExceptionFilter } from '../common/api-exception.filter.js';
import { PrismaService } from '../prisma/prisma.service.js';

process.env.WARMUP = 'false';
process.env.RATE_LIMIT_ENABLED = 'false';

const PASSWORD = 'correct horse battery';
const run = Date.now();
const email = (name: string) => `it-area-${name}-${run}@where2open.test`;
const emails = ['a', 'b'].map(email);

describe('district and sangkat selection', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const cookies: Record<string, string> = {};
  const ids: Record<string, string> = {};
  let districts: Array<{ id: string; name: string; code: string }> = [];
  let sangkats: Array<{ pcode: string; name: string; khanCode: string }> = [];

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
    ({ districts, sangkats } = (await api().get('/areas').expect(200)).body);
  }, 120_000);

  afterAll(async () => {
    const userIds = Object.values(ids);
    await prisma.analysisRun.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.businessProfile.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.subscriptionEvent.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { email: { in: emails } } });
    await prisma.devMail.deleteMany({ where: { toEmail: { in: emails } } });
    await app.close();
  });

  const khan = (name: string) => districts.find((d) => d.name === name)!;
  const cells = (districtIds: string[], sangkatPcodes: string[] = []) =>
    app.get(CandidatesService).cells({ districtIds, sangkatPcodes, cellM: 250 });
  const outside = async (points: Array<{ lng: number; lat: number }>, ids: string[]) => {
    const rows = await prisma.$queryRaw<{ n: number }[]>`
      WITH area AS (SELECT ST_Buffer(ST_Union(boundary), 0.00001) AS g FROM geographic_areas WHERE id = ANY(${ids}::uuid[]))
      SELECT count(*)::int AS n
        FROM unnest(${points.map((p) => p.lng)}::float8[], ${points.map((p) => p.lat)}::float8[]) AS t(lng, lat), area
       WHERE NOT ST_Covers(area.g, ST_SetSRID(ST_MakePoint(t.lng, t.lat), 4326))`;
    return rows[0].n;
  };

  it('keeps every candidate inside one, two or all chosen districts', async () => {
    expect(districts).toHaveLength(14);
    for (const names of [['Daun Penh'], ['Chamkar Mon', 'Toul Kork']]) {
      const ids = names.map((n) => khan(n).id);
      const found = await cells(ids);
      expect(found.length).toBeGreaterThan(20);
      expect(await outside(found, ids)).toBe(0);
    }
    const all = await cells(districts.map((d) => d.id));
    expect(all.length).toBe((await cells([])).length);
  }, 120_000);

  it('narrows a district to its sangkats and leaves the other districts whole', async () => {
    const daun = khan('Daun Penh');
    const mon = khan('Chamkar Mon');
    const picked = sangkats.filter((s) => s.khanCode === daun.code).slice(0, 2).map((s) => s.pcode);
    const narrowed = await cells([daun.id], picked);
    expect(narrowed.length).toBeGreaterThan(0);
    expect(narrowed.length).toBeLessThan((await cells([daun.id])).length);
    expect(await outside(narrowed, [daun.id])).toBe(0);
    const mixed = await cells([daun.id, mon.id], picked);
    expect(mixed.length).toBe(narrowed.length + (await cells([mon.id])).length);
  }, 120_000);

  it('reports coverage for the chosen districts together', async () => {
    const get = async (ids: string[]) =>
      (await api().get('/coverage').query({ districtIds: ids.join(',') }).set('Cookie', cookies.a).expect(200)).body;
    const one = await get([khan('Daun Penh').id]);
    const two = await get([khan('Daun Penh').id, khan('Toul Kork').id]);
    expect(two.area.name).toBe('Daun Penh, Toul Kork');
    expect(two.area.areaKm2).toBeGreaterThan(one.area.areaKm2);
  });

  it('rejects a sangkat outside the chosen districts and a primary group that was not selected', async () => {
    const stray = sangkats.find((s) => s.khanCode !== khan('Daun Penh').code)!.pcode;
    const draft = await api().post('/analysis-runs').set('Cookie', cookies.a).send({ businessTypeId: 'specialty-cafe', name: 'Area test' }).expect(201);
    const patch = (body: object) => api().patch(`/analysis-runs/${draft.body.id}`).set('Cookie', cookies.a).send(body);
    await patch({ inputs: { area: { city: 'phnom-penh', districtIds: [khan('Daun Penh').id], sangkatPcodes: [stray] } } }).expect(422);
    await patch({ inputs: { area: { city: 'phnom-penh', districtIds: ['00000000-0000-4000-8000-000000000000'] } } }).expect(404);
    await patch({ inputs: { targetCustomers: ['students'], primaryCustomer: 'tourists' } }).expect(422);
    await patch({ businessTypeId: 'bakery' }).expect(422);
    const saved = await patch({
      businessTypeId: 'restaurant',
      inputs: { targetCustomers: ['students'], primaryCustomer: 'students', area: { city: 'phnom-penh', districtIds: [khan('Daun Penh').id, khan('Toul Kork').id] } },
    }).expect(200);
    expect(saved.body.businessTypeId).toBe('restaurant');
    expect(saved.body.inputs.area.districtIds).toHaveLength(2);
  });
});
