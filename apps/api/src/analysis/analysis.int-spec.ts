import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { readFileSync } from 'node:fs';
import request from 'supertest';
import { AppModule } from '../app.module.js';
import { ApiExceptionFilter } from '../common/api-exception.filter.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { AnalysisService } from './analysis.service.js';
import { signIn, type TestSession } from '../testing/session.js';

// Needs the Docker database with migrations, seed and data/pipeline/load_bundles.py applied (see README).
process.env.WARMUP = 'false';
process.env.RATE_LIMIT_ENABLED = 'false';

const root = new URL('../../../../', import.meta.url);
const sites = Object.fromEntries(
  (JSON.parse(readFileSync(new URL('packages/scoring/test/vectors/pop_multi.json', root), 'utf8')) as Array<{ id: string; lng: number; lat: number }>).map((s) => [s.id, s]),
);
const vectors = (JSON.parse(readFileSync(new URL('packages/scoring/test/vectors/0proto-analyses.json', root), 'utf8')) as {
  cases: Array<{ name: string; expected: { score: number; factors: Record<string, { value: number | null }> } }>;
}).cases;

const TOTAL_TOLERANCE = 1;
const FACTOR_TOLERANCE = 6;

describe('POST /analyses against PostGIS', () => {
  let session: TestSession;
  let app: INestApplication;
  let prisma: PrismaService;
  const created: string[] = [];

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalFilters(new ApiExceptionFilter());
    await app.init();
    prisma = app.get(PrismaService);
    session = await signIn(prisma);
    await app.get(AnalysisService).warmUp();
  }, 60_000);

  afterAll(async () => {
    const rows = await prisma.locationAnalysis.findMany({ where: { id: { in: created } }, select: { candidateLocationId: true } });
    await prisma.locationAnalysis.deleteMany({ where: { id: { in: created } } });
    await prisma.candidateLocation.deleteMany({ where: { id: { in: rows.map((r) => r.candidateLocationId) } } });
    await session.remove();
    await app.close();
  });

  const analyse = (body: unknown) => request(app.getHttpServer()).post('/analyses').set('Cookie', session.cookie).send(body as object);

  it.each(['bkk1-st282', 'ttp-st155', 'sensok-st1003'])(
    'scores %s like 0proto (total +-%i, factors +-%i)'.replace('%i', String(TOTAL_TOLERANCE)).replace('%i', String(FACTOR_TOLERANCE)),
    async (id) => {
      for (const radiusM of [500, 1000, 2000]) {
        const res = await analyse({ lng: sites[id].lng, lat: sites[id].lat, radiusM, businessTypeId: 'specialty-cafe' }).expect(201);
        created.push(res.body.id);
        const expected = vectors.find((c) => c.name === `${id} r=${radiusM} specialty_cafe`)!.expected;
        expect(Math.abs(res.body.total - expected.score)).toBeLessThanOrEqual(TOTAL_TOLERANCE);
        for (const [key, want] of Object.entries(expected.factors)) {
          expect(res.body.factors[key].status).toBe('ok');
          expect(Math.abs(res.body.factors[key].score - (want.value as number))).toBeLessThanOrEqual(FACTOR_TOLERANCE);
        }
        expect(res.body.provenance.length).toBe(4);
      }
    },
    30_000,
  );

  it('scores the restaurant preview type with every factor present but never with high confidence', async () => {
    const res = await analyse({ lng: sites['sensok-st1003'].lng, lat: sites['sensok-st1003'].lat, radiusM: 1000, businessTypeId: 'restaurant' }).expect(201);
    created.push(res.body.id);
    expect(res.body.businessType).toMatchObject({ id: 'restaurant', isTuned: false });
    for (const key of ['population', 'target', 'competition', 'accessibility', 'facilities']) expect(res.body.factors[key].status).toBe('ok');
    expect(res.body.confidence).not.toBe('high');
    expect(res.body.confidenceReason).toBe('custom-generic-model');
  });

  it('scores the general type without a competition factor and re-normalizes the other weights', async () => {
    const res = await analyse({ lng: sites['sensok-st1003'].lng, lat: sites['sensok-st1003'].lat, radiusM: 1000, businessTypeId: 'general' }).expect(201);
    created.push(res.body.id);
    expect(res.body.businessType).toMatchObject({ id: 'general', isTuned: false });
    expect(res.body.factors.competition.status).toBe('missing');
    expect(res.body.factors.competition.missingReason.code).toBe('no-types-configured');
    expect(res.body.missingFactors).toContain('competition');
    for (const key of ['population', 'target', 'accessibility', 'facilities']) expect(res.body.factors[key].status).toBe('ok');
    const effective = ['population', 'target', 'accessibility', 'facilities'].reduce((sum, k) => sum + res.body.factors[k].effectiveWeight, 0);
    expect(effective).toBeCloseTo(1, 5);
    expect(res.body.confidence).not.toBe('high');
  });

  it('stores the analysis and returns the same result by id', async () => {
    const created1 = await analyse({ lng: sites['tk-st315'].lng, lat: sites['tk-st315'].lat, businessTypeId: 'specialty-cafe' }).expect(201);
    created.push(created1.body.id);
    const fetched = await request(app.getHttpServer()).get(`/analyses/${created1.body.id}`).expect(200);
    expect(fetched.body).toEqual(created1.body);
    const row = await prisma.locationAnalysis.findUnique({ where: { id: created1.body.id }, include: { factors: true, datasetReferences: true } });
    expect(row?.factors).toHaveLength(5);
    expect(row?.datasetReferences).toHaveLength(4);
    expect(Number(row?.overallScore)).toBe(created1.body.total);
  });

  it('answers errors with the one error shape', async () => {
    const outside = await analyse({ lng: 2.35, lat: 48.85, businessTypeId: 'specialty-cafe' }).expect(422);
    expect(outside.body.error.code).toBe('outside_service_area');
    const weights = await analyse({ lng: 104.9255, lat: 11.5528, businessTypeId: 'specialty-cafe', weights: { population: 100 } }).expect(403);
    expect(weights.body.error.code).toBe('custom_weights_require_account');
    await request(app.getHttpServer()).get('/analyses/not-a-uuid').expect(422);
    await request(app.getHttpServer()).get('/analyses/00000000-0000-4000-8000-000000000000').expect(404);
    const missing = await request(app.getHttpServer()).get('/nothing').expect(404);
    expect(missing.body.error.code).toBe('not_found');
  });

  it('keeps p95 latency under 1 second once the city references are warm', async () => {
    const points = Object.values(sites);
    const times: number[] = [];
    for (let i = 0; i < 30; i++) {
      const s = points[i % points.length];
      const t0 = performance.now();
      const res = await analyse({ lng: s.lng, lat: s.lat, radiusM: [500, 1000, 2000][i % 3], businessTypeId: 'specialty-cafe' }).expect(201);
      times.push(performance.now() - t0);
      created.push(res.body.id);
    }
    times.sort((a, b) => a - b);
    const p95 = times[Math.floor(times.length * 0.95) - 1];
    console.log(`p95 over 30 analyses: ${Math.round(p95)} ms`);
    expect(p95).toBeLessThan(1000);
  }, 60_000);

  it('serves layers and datasets with provenance', async () => {
    const pois = await request(app.getHttpServer()).get('/layers/pois?bbox=104.92,11.55,104.93,11.56&subcategories=cafe&limit=5').expect(200);
    expect(pois.body.features.length).toBeGreaterThan(0);
    expect(pois.body.features.every((f: { properties: { subcategory: string } }) => f.properties.subcategory === 'cafe')).toBe(true);
    expect(pois.body.meta).toMatchObject({ class: 'open', licence: 'ODbL 1.0' });
    await request(app.getHttpServer()).get('/layers/roads').expect(422);
    await request(app.getHttpServer()).get('/layers/popgrid?bbox=100,0,110,20').expect(422);
    await request(app.getHttpServer()).get('/layers/nope').expect(404);
    const datasets = await request(app.getHttpServer()).get('/datasets').expect(200);
    expect(datasets.body.items.map((d: { dataset: string }) => d.dataset).sort()).toEqual(['khan_boundaries', 'major_roads', 'osm_water', 'places', 'population_grid_2020', 'sangkat_boundaries', 'street_network']);
    const streets = await request(app.getHttpServer()).get('/layers/streets?bbox=104.92,11.55,104.93,11.56&limit=50').expect(200);
    expect(streets.body.features.length).toBeGreaterThan(0);
    expect(streets.body.meta).toMatchObject({ class: 'open', licence: 'ODbL 1.0', displayOnly: true });
    const majorTypes = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary'];
    expect(streets.body.features.every((f: { properties: { roadType: string } }) => !majorTypes.includes(f.properties.roadType))).toBe(true);
    await request(app.getHttpServer()).get('/layers/streets').expect(422);
    const types = await request(app.getHttpServer()).get('/business-types').expect(200);
    expect(types.body.items.map((t: { id: string; isTuned: boolean; parentCategory: string }) => [t.id, t.isTuned, t.parentCategory])).toEqual([
      ['specialty-cafe', true, 'food'],
      ['general', false, 'general'],
      ['convenience', false, 'retail'],
      ['hotel', false, 'hospitality'],
      ['pharmacy', false, 'health'],
      ['restaurant', false, 'food'],
    ]);
  });

  it('can use the GiST indexes for the three spatial predicates', async () => {
    const explain = async (build: (tx: PrismaService) => Promise<unknown>) =>
      JSON.stringify(
        await prisma.$transaction(async (tx) => {
          await tx.$executeRaw`SET LOCAL enable_seqscan = off`;
          return build(tx as unknown as PrismaService);
        }),
      );

    const pois = await explain((tx) => tx.$queryRaw`
      EXPLAIN SELECT 1 FROM points_of_interest
       WHERE ST_DWithin(location, ST_SetSRID(ST_MakePoint(104.9255, 11.5528), 4326)::geography, 500)`);
    expect(pois).toContain('points_of_interest_location_idx');

    const roads = await explain((tx) => tx.$queryRaw`
      EXPLAIN SELECT 1 FROM road_segments
       WHERE ST_DWithin(geometry::geography, ST_SetSRID(ST_MakePoint(104.9255, 11.5528), 4326)::geography, 500)`);
    expect(roads).toContain('road_segments_geography_idx');

    const cells = await explain((tx) => tx.$queryRaw`
      EXPLAIN SELECT 1 FROM population_grid_cells
       WHERE geometry && ST_Buffer(ST_SetSRID(ST_MakePoint(104.9255, 11.5528), 4326)::geography, 1000)::geometry`);
    expect(cells).toContain('population_grid_cells_geometry_idx');
  });
});
