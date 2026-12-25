import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../app.module.js';
import { ApiExceptionFilter } from '../common/api-exception.filter.js';
import { PrismaService } from '../prisma/prisma.service.js';

process.env.WARMUP = 'false';
process.env.RATE_LIMIT_ENABLED = 'false';

const PASSWORD = 'correct horse battery';
const address = `it-area-${Date.now()}@where2open.test`;

interface Item {
  pcode: string;
  name: string;
  nameKm: string | null;
  khanCode: string;
  khanName: string | null;
  population: number;
  areaKm2: number;
  densityPerKm2: number | null;
  places: number;
  placesPer10k: number | null;
  roadKm: number;
  dataCoverage: string;
  signal?: { level: string; gap: number | null; per10k: number | null; cityPer10k: number; note: string };
}

describe('area analytics against PostGIS (sangkats and khans)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let cookie = '';
  let userId = '';

  const api = () => request(app.getHttpServer());
  const get = (path: string) => api().get(path).set('Cookie', cookie);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalFilters(new ApiExceptionFilter());
    await app.init();
    prisma = app.get(PrismaService);
    await api().post('/auth/register').send({ fullName: 'Area Tester', email: address, password: PASSWORD, acceptTerms: true }).expect(202);
    const inbox = await api().get('/dev/inbox').query({ email: address }).expect(200);
    await api().post('/auth/verify-email').send({ token: new URL(inbox.body.items[0].link).searchParams.get('token') }).expect(200);
    const login = await api().post('/auth/login').send({ email: address, password: PASSWORD }).expect(200);
    cookie = (login.headers['set-cookie'] as unknown as string[])[0].split(';')[0];
    userId = login.body.user.id;
  }, 120_000);

  afterAll(async () => {
    await prisma.subscriptionEvent.deleteMany({ where: { userId } });
    await prisma.user.deleteMany({ where: { email: address } });
    await prisma.devMail.deleteMany({ where: { toEmail: address } });
    await app.close();
  });

  it('needs a session for the analytics but not for the map layer', async () => {
    await api().get('/sangkats').expect(401);
    await api().get('/sangkats/anything').expect(401);
    await api().get('/khan-summaries').expect(401);
    await api().get('/layers/sangkats').expect(200);
  });

  it('lists all 105 sangkats with the measures, the units and where the data comes from', async () => {
    const res = await get('/sangkats').expect(200);
    const items: Item[] = res.body.items;
    expect(items).toHaveLength(105);
    expect(items.reduce((a, i) => a + i.population, 0)).toBe(2_585_775);
    expect(items.reduce((a, i) => a + i.places, 0)).toBe(9_319);
    expect(new Set(items.map((i) => i.khanCode)).size).toBe(14);
    for (const i of items) {
      expect(['High', 'Medium', 'Low']).toContain(i.dataCoverage);
      expect(i.roadKm).toBeGreaterThanOrEqual(0);
      expect(i.densityPerKm2).toBeCloseTo(i.population / i.areaKm2, 0);
      expect(i.khanName).toBeTruthy();
      expect(i.signal).toBeUndefined();
    }
    expect(res.body.meta.classes).toMatchObject({ boundaries: 'open', population: 'calculated', placeCounts: 'calculated' });
    expect(res.body.meta.notes.join(' ')).toMatch(/model estimate/i);
    expect(res.body.meta.attribution).toMatch(/OCHA COD-AB.*CC BY-IGO.*WorldPop/s);
    const datasets = res.body.meta.provenance.map((p: { dataset: string }) => p.dataset).sort();
    expect(datasets).toEqual(['major_roads', 'places', 'population_grid_2020', 'sangkat_boundaries']);
    const sangkat = res.body.meta.provenance.find((p: { dataset: string }) => p.dataset === 'sangkat_boundaries');
    expect(sangkat.licence).toBeTruthy();
    expect(sangkat.retrievedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(sangkat.limitations).toMatch(/model estimate|calculated/i);
  });

  it('sorts, and filters by khan and by coverage', async () => {
    const desc: Item[] = (await get('/sangkats?sort=population&order=desc').expect(200)).body.items;
    expect(desc[0].population).toBe(124_064);
    const asc: Item[] = (await get('/sangkats?sort=population&order=asc').expect(200)).body.items;
    expect(asc[0].population).toBe(1_613);

    const high: Item[] = (await get('/sangkats?coverage=High').expect(200)).body.items;
    expect(high).toHaveLength(18);
    expect(high.every((i) => i.dataCoverage === 'High')).toBe(true);
    const two: Item[] = (await get('/sangkats?coverage=High,Low').expect(200)).body.items;
    expect(two).toHaveLength(54);

    const khan = desc[0].khanCode;
    const one: Item[] = (await get(`/sangkats?khan=${khan}`).expect(200)).body.items;
    expect(one.length).toBeGreaterThan(0);
    expect(one.every((i) => i.khanCode === khan)).toBe(true);

    const byName: Item[] = (await get('/sangkats?sort=name&order=asc').expect(200)).body.items;
    expect(byName.map((i) => i.name)).toEqual([...byName.map((i) => i.name)].sort((a, b) => a.localeCompare(b)));
  });

  it('rejects bad queries with the one error shape', async () => {
    await get('/sangkats?sort=revenue').expect(422);
    await get('/sangkats?order=sideways').expect(422);
    await get('/sangkats?coverage=Huge').expect(422);
    await get('/sangkats?subcategories=not_a_category').expect(422);
    await get('/sangkats?businessType=specialty-cafe&subcategories=cafe').expect(422);
    await get('/sangkats?businessType=nope').expect(404);
  });

  it('adds an opportunity signal for a business type, with a verdict only where the data supports one', async () => {
    const res = await get('/sangkats?businessType=specialty-cafe').expect(200);
    const items: Item[] = res.body.items;
    expect(res.body.meta.reference.placesPer10k).toBeGreaterThan(0);
    expect(res.body.meta.reference.category.subcategories.length).toBeGreaterThan(0);
    const rate = res.body.meta.reference.category.per10k;
    expect(rate).toBeGreaterThan(0);
    for (const i of items) {
      expect(i.signal).toBeDefined();
      expect(i.signal!.cityPer10k).toBeCloseTo(rate, 6);
      if (i.dataCoverage === 'Low') {
        expect(i.signal!.level).toBe('insufficient_coverage');
        expect(i.signal!.gap).toBeNull();
      }
      expect(i.signal!.note).not.toMatch(/guaranteed|will succeed|profit/i);
    }
    const levels = new Set(items.map((i) => i.signal!.level));
    expect(levels.has('insufficient_coverage')).toBe(true);
    const verdicts = items.filter((i) => ['under_represented', 'in_line', 'over_represented'].includes(i.signal!.level));
    expect(verdicts.length).toBeGreaterThan(0);
    expect(verdicts.every((i) => i.dataCoverage !== 'Low' && i.population >= 5000)).toBe(true);
  });

  it('sorts by gap with the areas that have no verdict last', async () => {
    const items: Item[] = (await get('/sangkats?businessType=specialty-cafe&sort=gap&order=desc').expect(200)).body.items;
    const gaps = items.map((i) => i.signal!.gap);
    const firstNull = gaps.findIndex((g) => g === null);
    expect(firstNull).toBeGreaterThan(0);
    expect(gaps.slice(firstNull).every((g) => g === null)).toBe(true);
    const numbers = gaps.slice(0, firstNull) as number[];
    expect(numbers).toEqual([...numbers].sort((a, b) => b - a));
    await get('/sangkats?sort=gap').expect(422);
  });

  it('accepts raw subcategories as the category', async () => {
    const res = await get('/sangkats?subcategories=cafe,tea_shop').expect(200);
    expect(res.body.meta.reference.category.subcategories).toEqual(['cafe', 'tea_shop']);
  });

  it('describes one sangkat: counts by category add up, roads, khan outline note, sources', async () => {
    const list: Item[] = (await get('/sangkats?coverage=High&sort=population&order=desc').expect(200)).body.items;
    const pick = list[0];
    const res = await get(`/sangkats/${pick.pcode}`).expect(200);
    expect(res.body.sangkat).toMatchObject({ pcode: pick.pcode, name: pick.name, places: pick.places, population: pick.population });
    expect(res.body.sangkat.khan).toMatchObject({ code: pick.khanCode });
    expect(res.body.sangkat.khan.source).toMatch(/COD-AB/);
    expect(res.body.sangkat.khan.note).toMatch(/OpenStreetMap/);
    const total = res.body.categories.reduce((a: number, c: { count: number }) => a + c.count, 0);
    expect(total).toBe(pick.places);
    const counts = res.body.categories.map((c: { count: number }) => c.count);
    expect(counts).toEqual([...counts].sort((a: number, b: number) => b - a));
    expect(res.body.roads.km).toBeCloseTo(pick.roadKm, 1);
    const byType = res.body.roads.byType.reduce((a: number, r: { km: number }) => a + r.km, 0);
    expect(byType).toBeCloseTo(res.body.roads.km, 1);
    expect(res.body.meta.provenance).toHaveLength(4);
    expect(res.body.meta.classes.population).toBe('calculated');
    expect(res.body.limitations.join(' ')).toMatch(/not (a )?(proof|census)|model estimate/i);
  });

  it('adds the signal to one sangkat when a business type is given, and 404s for an unknown code', async () => {
    const list: Item[] = (await get('/sangkats?coverage=High').expect(200)).body.items;
    const res = await get(`/sangkats/${list[0].pcode}?businessType=specialty-cafe`).expect(200);
    expect(res.body.signal.level).toBeTruthy();
    expect(res.body.recommendation).toMatchObject({ kind: 'cafe', preview: false });
    await get('/sangkats/000000').expect(404);
    await get(`/sangkats/${'x'.repeat(60)}`).expect(422);
  });

  it('reads one sangkat for café, restaurant and mart in plain words: a verdict only where the data allows, previews marked, what to verify always listed', async () => {
    const list: Item[] = (await get('/sangkats?coverage=High&sort=population&order=desc').expect(200)).body.items;
    const code = list[0].pcode;
    const plain = await get(`/sangkats/${code}`).expect(200);
    expect(plain.body.recommendation).toBeUndefined();
    for (const [type, kind, preview] of [['specialty-cafe', 'cafe', false], ['restaurant', 'restaurant', true], ['convenience', 'mart', true]] as const) {
      const r = (await get(`/sangkats/${code}?businessType=${type}`).expect(200)).body.recommendation;
      expect(r).toMatchObject({ kind, preview });
      expect(['worth_a_look', 'in_line', 'crowded']).toContain(r.level);
      expect(r.verify.length).toBeGreaterThanOrEqual(3);
      expect(r.evidence.map((e: { field: string }) => e.field)).toEqual(expect.arrayContaining(['population', 'dataCoverage', 'signal.places']));
      expect(r.headline).not.toMatch(/guarantee|profit|will succeed/i);
    }
    const low: Item[] = (await get('/sangkats?coverage=Low').expect(200)).body.items;
    const thin = (await get(`/sangkats/${low[0].pcode}?businessType=specialty-cafe`).expect(200)).body.recommendation;
    expect(thin).toMatchObject({ level: 'no_verdict', confidence: 'low' });
    const general = (await get(`/sangkats/${code}?businessType=general`).expect(200)).body.recommendation;
    expect(general).toMatchObject({ kind: 'general', level: 'no_verdict' });
  });

  it('summarises the 14 khans and keeps the totals equal to the sangkats', async () => {
    const res = await get('/khan-summaries').expect(200);
    const items = res.body.items as Array<{ khanCode: string; name: string; sangkatCount: number; population: number; places: number; roadKm: number; coverage: Record<string, number>; dataCoverage: string }>;
    expect(items).toHaveLength(14);
    expect(items.reduce((a, i) => a + i.population, 0)).toBe(2_585_775);
    expect(items.reduce((a, i) => a + i.sangkatCount, 0)).toBe(105);
    expect(items.reduce((a, i) => a + i.places, 0)).toBe(9_319);
    for (const i of items) {
      expect(i.name).toBeTruthy();
      expect(i.coverage.High + i.coverage.Medium + i.coverage.Low).toBe(i.sangkatCount);
    }
    const sorted = (await get('/khan-summaries?sort=population&order=desc').expect(200)).body.items as Array<{ population: number }>;
    expect(sorted.map((i) => i.population)).toEqual([...sorted.map((i) => i.population)].sort((a, b) => b - a));
    const withSignal = (await get('/khan-summaries?businessType=specialty-cafe').expect(200)).body.items as Array<{ signal: { level: string } }>;
    expect(withSignal.every((i) => typeof i.signal.level === 'string')).toBe(true);
  });

  it('serves the sangkat boundaries as a map layer with the licence', async () => {
    const res = await api().get('/layers/sangkats').expect(200);
    expect(res.body.type).toBe('FeatureCollection');
    expect(res.body.features).toHaveLength(105);
    const f = res.body.features[0];
    expect(f.geometry.type).toMatch(/Polygon/);
    expect(Object.keys(f.properties)).toEqual(expect.arrayContaining(['pcode', 'name', 'khanCode', 'population', 'dataCoverage']));
    expect(res.body.meta).toMatchObject({ layer: 'sangkats', count: 105, class: 'open' });
    expect(res.body.meta.licence).toBeTruthy();
    expect(res.body.meta.populationNote).toMatch(/model estimate/i);
  });

  it('answers the list in well under 1.5 s (reports the timing)', async () => {
    const times: number[] = [];
    for (let n = 0; n < 5; n++) {
      const t = Date.now();
      await get('/sangkats?businessType=specialty-cafe').expect(200);
      times.push(Date.now() - t);
    }
    console.log(`GET /sangkats timings ms: ${times.join(', ')}`);
    expect(Math.max(...times)).toBeLessThan(1500);
  });
});
