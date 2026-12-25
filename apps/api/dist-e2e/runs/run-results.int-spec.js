import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import { Test } from '@nestjs/testing';
import { MAX_EXTRA_DETAILS, MIN_SITE_SPACING_M, TOP_SITES } from '@where2open/contracts';
import { combineExact, selectSpaced } from '@where2open/scoring';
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
const email = (name) => `it-res-${name}-${run}@where2open.test`;
const names = ['a', 'b'];
describe('results: cells for live re-ranking, extra details, catchments and saved sites', () => {
    let app;
    let prisma;
    let worker;
    let runId;
    let cells;
    const cookies = {};
    const ids = {};
    const api = () => request(app.getHttpServer());
    async function signUp(name) {
        const address = email(name);
        await api().post('/auth/register').send({ fullName: `Res ${name}`, email: address, password: PASSWORD, acceptTerms: true }).expect(202);
        const inbox = await api().get('/dev/inbox').query({ email: address }).expect(200);
        await api().post('/auth/verify-email').send({ token: new URL(inbox.body.items[0].link).searchParams.get('token') }).expect(200);
        const login = await api().post('/auth/login').send({ email: address, password: PASSWORD }).expect(200);
        cookies[name] = login.headers['set-cookie'][0].split(';')[0];
        ids[name] = login.body.user.id;
    }
    beforeAll(async () => {
        const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
        app = moduleRef.createNestApplication();
        app.useGlobalFilters(new ApiExceptionFilter());
        await app.init();
        prisma = app.get(PrismaService);
        worker = app.get(RunWorker);
        for (const name of names)
            await signUp(name);
        const areas = (await api().get('/areas').expect(200)).body;
        const district = areas.districts.find((d) => d.name === 'Chamkar Mon').id;
        const created = await api().post('/analysis-runs').set('Cookie', cookies.a).send({ name: 'Results run', businessTypeId: 'specialty-cafe' }).expect(201);
        runId = created.body.id;
        await api()
            .patch(`/analysis-runs/${runId}`)
            .set('Cookie', cookies.a)
            .send({ step: 6, inputs: { targetCustomers: ['students'], area: { city: 'phnom-penh', districtId: district }, preferences: { radiusM: 1000 } } })
            .expect(200);
        await api().post(`/analysis-runs/${runId}/generate`).set('Cookie', cookies.a).expect(202);
        await worker.runNext();
        cells = (await api().get(`/analysis-runs/${runId}/cells`).set('Cookie', cookies.a).expect(200)).body;
    }, 240_000);
    afterAll(async () => {
        const userIds = Object.values(ids);
        const runs = await prisma.analysisRun.findMany({ where: { userId: { in: userIds } }, select: { id: true, discoverySearchId: true } });
        await prisma.savedLocation.deleteMany({ where: { locationAnalysis: { analysisRunId: { in: runs.map((r) => r.id) } } } });
        await prisma.locationAnalysis.deleteMany({ where: { analysisRunId: { in: runs.map((r) => r.id) } } });
        await prisma.candidateLocation.deleteMany({ where: { discoverySearchId: { in: runs.map((r) => r.discoverySearchId).filter((s) => !!s) } } });
        await prisma.discoverySearch.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.researchProject.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.analysisRun.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.businessProfile.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.subscriptionEvent.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.user.deleteMany({ where: { email: { in: names.map(email) } } });
        await prisma.devMail.deleteMany({ where: { toEmail: { in: names.map(email) } } });
        await app.close();
    });
    const results = async () => (await api().get(`/analysis-runs/${runId}/results`).set('Cookie', cookies.a).expect(200)).body;
    it('describes each top site with its factors, strengths and weak points', async () => {
        const { sites } = await results();
        expect(sites.length).toBeGreaterThan(0);
        expect(sites.length).toBeLessThanOrEqual(TOP_SITES);
        for (const s of sites) {
            expect(Object.keys(s.factors).sort()).toEqual(['accessibility', 'competition', 'facilities', 'population', 'target']);
            for (const k of s.strengths)
                expect(s.factors[k]).toBeGreaterThanOrEqual(65);
            for (const k of s.weaknesses)
                expect(s.factors[k]).toBeLessThan(45);
        }
    });
    it('says which open datasets and model the run used, from its own stored results, and never lists the display-only streets', async () => {
        const { provenance, modelVersion } = await results();
        const names = provenance.map((p) => p.dataset).sort();
        expect(names).toEqual(['khan_boundaries', 'major_roads', 'places', 'population_grid_2020']);
        for (const p of provenance) {
            expect(p.source).toBeTruthy();
            expect(p.licence).toBeTruthy();
            expect(p.retrievedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        }
        expect(modelVersion).toBeTruthy();
    });
    it('exports every scored cell, only to the owner and only when done', async () => {
        const summary = (await api().get(`/analysis-runs/${runId}`).set('Cookie', cookies.a)).body.summary;
        expect(cells.radiusM).toBe(1000);
        expect(Object.keys(cells.weights).sort()).toEqual(['accessibility', 'competition', 'facilities', 'population', 'target']);
        expect(Object.values(cells.weights).reduce((a, b) => a + b, 0)).toBe(100);
        expect(cells.cells).toHaveLength(summary.cells.kept);
        expect(cells.cells.every((c) => c.length === 18)).toBe(true);
        await api().get(`/analysis-runs/${runId}/cells`).expect(401);
        await api().get(`/analysis-runs/${runId}/cells`).set('Cookie', cookies.b).expect(404);
        const draft = await api().post('/analysis-runs').set('Cookie', cookies.a).send({ name: 'Not run', businessTypeId: 'specialty-cafe' }).expect(201);
        expect((await api().get(`/analysis-runs/${draft.body.id}/cells`).set('Cookie', cookies.a).expect(409)).body.error.code).toBe('run_not_ready');
    });
    it('stores the figures behind every scored cell, and leaves them empty for earlier runs', async () => {
        expect(cells.hasCounts).toBe(true);
        for (const c of cells.cells) {
            expect(typeof c[8]).toBe('number');
            expect(c[9]).toBeGreaterThanOrEqual(0);
            expect(c[12]).toBeGreaterThanOrEqual(0);
        }
        expect(cells.cells.some((c) => c[16] === 'chamkar_mon')).toBe(true);
        const tagged = cells.cells.find((c) => c[17] !== null);
        expect(cells.sangkats[tagged[17]]).toBeTruthy();
        const { sites } = await results();
        const top = cells.cells.find((c) => Math.abs(c[1] - sites[0].lng) < 1e-6 && Math.abs(c[2] - sites[0].lat) < 1e-6);
        const catchments = await api().get(`/analyses/${sites[0].analysisId}/catchments`).set('Cookie', cookies.a).expect(200);
        const atRadius = catchments.body.items.find((i) => i.radiusM === 1000);
        expect(top[9]).toBe(atRadius.residents);
        expect(top[10]).toBe(atRadius.competitors);
        expect(top[11]).toBe(atRadius.magnets);
        expect(top[12]).toBe(atRadius.facilities);
        expect(top[13]).toBe(atRadius.busStops);
        await prisma.runCell.updateMany({
            where: { runId },
            data: { residents: null, competitors: null, magnets: null, commercialPlaces: null, busStops: null, roadLengthM: null, roadDistanceM: null, khanCode: null, sangkatPcode: null },
        });
        const earlier = (await api().get(`/analysis-runs/${runId}/cells`).set('Cookie', cookies.a).expect(200)).body;
        expect(earlier.hasCounts).toBe(false);
        expect(earlier.cells[0][9]).toBeNull();
        expect(earlier.cells[0][8]).toBe(cells.cells[0][8]);
    });
    it('re-ranks in the browser exactly as the server ranked, so the listed areas match the stored top sites', async () => {
        const keys = ['population', 'target', 'competition', 'accessibility', 'facilities'];
        const scored = cells.cells
            .map((c) => ({ index: c[0], lng: c[1], lat: c[2], score: combineExact(Object.fromEntries(keys.map((k, i) => [k, c[3 + i]])), cells.weights) }))
            .filter((c) => c.score !== null);
        const top = selectSpaced(scored, TOP_SITES, MIN_SITE_SPACING_M);
        const { sites } = await results();
        expect(top.map((t) => [t.lng, t.lat])).toEqual(sites.map((s) => [s.lng, s.lat]));
    });
    it('opens full details for any cell, once, a few per run, and only for the owner', async () => {
        const { sites } = await results();
        const topCell = cells.cells.find((c) => Math.abs(c[1] - sites[0].lng) < 1e-6 && Math.abs(c[2] - sites[0].lat) < 1e-6);
        const known = await api().post(`/analysis-runs/${runId}/details`).set('Cookie', cookies.a).send({ cellIndex: topCell[0] }).expect(200);
        expect(known.body.analysisId).toBe(sites[0].analysisId);
        const stored = new Set(sites.map((s) => `${s.lng},${s.lat}`));
        const extra = cells.cells.filter((c) => !stored.has(`${c[1]},${c[2]}`));
        const first = await api().post(`/analysis-runs/${runId}/details`).set('Cookie', cookies.a).send({ cellIndex: extra[0][0] }).expect(200);
        const again = await api().post(`/analysis-runs/${runId}/details`).set('Cookie', cookies.a).send({ cellIndex: extra[0][0] }).expect(200);
        expect(again.body.analysisId).toBe(first.body.analysisId);
        const detail = await api().get(`/analyses/${first.body.analysisId}`).set('Cookie', cookies.a).expect(200);
        expect(detail.body.location.lng).toBeCloseTo(extra[0][1], 5);
        expect((await results()).sites).toHaveLength(sites.length);
        await api().post(`/analysis-runs/${runId}/details`).set('Cookie', cookies.b).send({ cellIndex: extra[0][0] }).expect(404);
        await api().post(`/analysis-runs/${runId}/details`).send({ cellIndex: 1 }).expect(401);
        await api().post(`/analysis-runs/${runId}/details`).set('Cookie', cookies.a).send({ cellIndex: 999_999 }).expect(404);
        await api().post(`/analysis-runs/${runId}/details`).set('Cookie', cookies.a).send({ cellIndex: -1 }).expect(422);
        for (let i = 1; i < MAX_EXTRA_DETAILS; i++) {
            await api().post(`/analysis-runs/${runId}/details`).set('Cookie', cookies.a).send({ cellIndex: extra[i][0] }).expect(200);
        }
        const over = await api().post(`/analysis-runs/${runId}/details`).set('Cookie', cookies.a).send({ cellIndex: extra[MAX_EXTRA_DETAILS][0] }).expect(409);
        expect(over.body.error.code).toBe('details_limit');
    }, 240_000);
    it('shows the same place at 500 m and 1 km', async () => {
        const { sites } = await results();
        const res = await api().get(`/analyses/${sites[0].analysisId}/catchments`).set('Cookie', cookies.a).expect(200);
        const [near, wide] = res.body.items;
        expect([near.radiusM, wide.radiusM]).toEqual([500, 1000]);
        expect(wide.residents).toBeGreaterThanOrEqual(near.residents);
        expect(wide.competitors).toBeGreaterThanOrEqual(near.competitors);
        expect(wide.facilities).toBeGreaterThanOrEqual(near.facilities);
        expect(typeof wide.competitorsPer10k === 'number' || wide.competitorsPer10k === null).toBe(true);
        await api().get(`/analyses/${sites[0].analysisId}/catchments`).expect(401);
        await api().get(`/analyses/${sites[0].analysisId}/catchments`).set('Cookie', cookies.b).expect(404);
    });
    it('saves a site with a note, changes it, removes it, and keeps it private', async () => {
        const { sites } = await results();
        const id = sites[1]?.analysisId ?? sites[0].analysisId;
        const saved = () => api().get(`/analyses/${id}/saved`).set('Cookie', cookies.a).expect(200);
        expect((await saved()).body).toEqual({ saved: false, note: null });
        const first = await api().put(`/analyses/${id}/save`).set('Cookie', cookies.a).send({ note: '  Near the school  ' }).expect(200);
        expect(first.body).toEqual({ saved: true, note: 'Near the school' });
        const second = await api().put(`/analyses/${id}/save`).set('Cookie', cookies.a).send({ note: 'Landlord is friendly' }).expect(200);
        expect(second.body.note).toBe('Landlord is friendly');
        expect(await prisma.savedLocation.count({ where: { locationAnalysisId: id } })).toBe(1);
        await api().get(`/analyses/${id}/saved`).set('Cookie', cookies.b).expect(404);
        await api().put(`/analyses/${id}/save`).set('Cookie', cookies.b).send({}).expect(404);
        await api().delete(`/analyses/${id}/save`).set('Cookie', cookies.b).expect(404);
        await api().put(`/analyses/${id}/save`).set('Cookie', cookies.a).send({ note: 'x'.repeat(2001) }).expect(422);
        await api().get(`/analyses/${id}/saved`).expect(401);
        await api().delete(`/analyses/${id}/save`).set('Cookie', cookies.a).expect(204);
        expect((await saved()).body).toEqual({ saved: false, note: null });
        expect((await api().put(`/analyses/${id}/save`).set('Cookie', cookies.a).send({}).expect(200)).body).toEqual({ saved: true, note: null });
    });
});
//# sourceMappingURL=run-results.int-spec.js.map