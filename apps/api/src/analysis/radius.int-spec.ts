import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { MODEL_VERSION, SUPPORTED_RADII_M, radiusNote } from '@where2open/scoring';
import { readFileSync } from 'node:fs';
import request from 'supertest';
import { AppModule } from '../app.module.js';
import { ApiExceptionFilter } from '../common/api-exception.filter.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { signIn, type TestSession } from '../testing/session.js';

// Needs the Docker database with migrations, the seed, data/pipeline/load_bundles.py and `pnpm --filter @where2open/api references:build`.
process.env.WARMUP = 'false';
process.env.RATE_LIMIT_ENABLED = 'false';

const root = new URL('../../../../', import.meta.url);
const sites = (JSON.parse(readFileSync(new URL('packages/scoring/test/vectors/pop_multi.json', root), 'utf8')) as Array<{ id: string; lng: number; lat: number }>);
const BKK1 = sites.find((s) => s.id === 'bkk1-st282')!;

describe('every supported radius against PostGIS (D-29)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let session: TestSession;
  const created: string[] = [];

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalFilters(new ApiExceptionFilter());
    await app.init();
    prisma = app.get(PrismaService);
    session = await signIn(prisma);
  }, 60_000);

  afterAll(async () => {
    const rows = await prisma.locationAnalysis.findMany({ where: { id: { in: created } }, select: { candidateLocationId: true } });
    await prisma.locationAnalysis.deleteMany({ where: { id: { in: created } } });
    await prisma.candidateLocation.deleteMany({ where: { id: { in: rows.map((r) => r.candidateLocationId) } } });
    await session.remove();
    await app.close();
  });

  const analyse = (body: object) => request(app.getHttpServer()).post('/analyses').set('Cookie', session.cookie).send(body);

  it('has a stored reference set for every radius, with its own values', async () => {
    const refs = await prisma.cityReference.findMany({ where: { modelVersion: MODEL_VERSION } });
    for (const radius of SUPPORTED_RADII_M) {
      const atRadius = refs.filter((r) => r.radiusM === radius);
      expect(atRadius.map((r) => r.metric).sort()).toEqual(expect.arrayContaining(['places', 'population', 'roadLength']));
      expect(atRadius.length).toBeGreaterThanOrEqual(6);
    }
    const population = refs.filter((r) => r.metric === 'population').sort((a, b) => a.radiusM - b.radiusM);
    expect(population.map((r) => r.radiusM)).toEqual([...SUPPORTED_RADII_M]);
    for (let i = 1; i < population.length; i++) expect(population[i].p50).toBeGreaterThan(population[i - 1].p50);
    expect(new Set(refs.map((r) => r.key)).size).toBe(refs.length);
  });

  it.each([...SUPPORTED_RADII_M])('scores a point at %i m with all five factors and the right radius warning', async (radiusM) => {
    const res = await analyse({ lng: BKK1.lng, lat: BKK1.lat, radiusM, businessTypeId: 'specialty-cafe' }).expect(201);
    created.push(res.body.id);
    expect(res.body.radiusM).toBe(radiusM);
    expect(res.body.total).toBeGreaterThanOrEqual(0);
    expect(res.body.total).toBeLessThanOrEqual(100);
    expect(res.body.missingFactors).toEqual([]);
    const note = radiusNote(radiusM);
    const codes = res.body.warnings.map((w: { code: string }) => w.code);
    if (note) {
      expect(res.body.warnings.find((w: { code: string; message: string }) => w.code === note.code).message).toBe(note.message);
    } else {
      expect(codes.filter((c: string) => c.startsWith('radius_'))).toEqual([]);
    }
  }, 60_000);

  it('rejects radii outside the list with a 422', async () => {
    for (const radiusM of [25, 750, 2500, 4000, 15000]) {
      const res = await analyse({ lng: BKK1.lng, lat: BKK1.lat, radiusM, businessTypeId: 'specialty-cafe' }).expect(422);
      expect(res.body.error.code).toBe('validation_failed');
      expect(res.body.error.details[0].message).toMatch(/radiusM must be one of 50, 100, 300, 500, 1000, 1500, 2000, 3000, 5000, 10000/);
    }
  });

  it('flags a comparison across radii as not like-for-like', async () => {
    const a = await analyse({ lng: BKK1.lng, lat: BKK1.lat, radiusM: 1000, businessTypeId: 'specialty-cafe' }).expect(201);
    const b = await analyse({ lng: BKK1.lng, lat: BKK1.lat, radiusM: 3000, businessTypeId: 'specialty-cafe' }).expect(201);
    created.push(a.body.id, b.body.id);
    const cmp = await request(app.getHttpServer()).post('/comparisons').set('Cookie', session.cookie).send({ analysisIds: [a.body.id, b.body.id] }).expect(201);
    expect(cmp.body.notes.map((n: { code: string }) => n.code)).toContain('mixed_radius');
    await prisma.locationComparison.delete({ where: { id: cmp.body.id } });
  }, 60_000);

  it('answers a 10 km analysis within 1.5 s at p95 (reports the timings)', async () => {
    const times: number[] = [];
    for (let i = 0; i < 30; i++) {
      const s = sites[i % sites.length];
      const t0 = performance.now();
      const res = await analyse({ lng: s.lng, lat: s.lat, radiusM: 10000, businessTypeId: 'specialty-cafe' }).expect(201);
      times.push(performance.now() - t0);
      created.push(res.body.id);
    }
    times.sort((a, b) => a - b);
    const p95 = times[Math.floor(times.length * 0.95) - 1];
    console.log(`10 km POST /analyses over 30 requests: min ${Math.round(times[0])} ms, median ${Math.round(times[15])} ms, p95 ${Math.round(p95)} ms, max ${Math.round(times[29])} ms`);
    expect(p95).toBeLessThan(1500);
  }, 120_000);

  it('uses the GiST indexes at 10 km, and reports the plans the planner picks by itself', async () => {
    const at = `ST_SetSRID(ST_MakePoint(${BKK1.lng}, ${BKK1.lat}), 4326)`;
    const queries: Record<string, { sql: string; index: string }> = {
      pois: { sql: `SELECT count(*) FROM points_of_interest WHERE subcategory = 'cafe' AND ST_DWithin(location, ${at}::geography, 10000)`, index: 'points_of_interest_location_idx' },
      road: { sql: `SELECT 1 FROM road_segments WHERE ST_DWithin(geometry::geography, ${at}::geography, 500)`, index: 'road_segments_geography_idx' },
      roadLength: { sql: `SELECT sum(ST_Length(ST_Intersection(geometry, ST_Buffer(${at}::geography, 10000)::geometry)::geography)) FROM road_segments WHERE geometry && ST_Buffer(${at}::geography, 10000)::geometry`, index: 'road_segments_geometry_idx' },
      population: { sql: `SELECT sum(population_estimate) FROM population_grid_cells WHERE geometry && ST_Buffer(${at}::geography, 10000)::geometry AND ST_Intersects(geometry, ST_Buffer(${at}::geography, 10000)::geometry)`, index: 'population_grid_cells_geometry_idx' },
    };
    const lines = async (sql: string, forceIndex: boolean) =>
      (
        await prisma.$transaction(async (tx) => {
          if (forceIndex) await tx.$executeRawUnsafe('SET LOCAL enable_seqscan = off');
          return tx.$queryRawUnsafe<Array<{ 'QUERY PLAN': string }>>(`EXPLAIN (ANALYZE, FORMAT TEXT) ${sql}`);
        })
      ).map((r) => r['QUERY PLAN']);
    for (const [name, q] of Object.entries(queries)) {
      const forced = await lines(q.sql, true);
      expect(forced.join('\n')).toContain(q.index);
      const natural = await lines(q.sql, false);
      const scan = natural.find((l) => /Seq Scan|Index Scan|Bitmap Index Scan|Index Only Scan/.test(l))?.trim().replace(/\s+\(cost.*$/, '');
      const exec = natural.find((l) => l.includes('Execution Time'))?.trim();
      console.log(`10 km ${name}: planner chooses "${scan}"; ${exec}`);
    }
  }, 60_000);
});
