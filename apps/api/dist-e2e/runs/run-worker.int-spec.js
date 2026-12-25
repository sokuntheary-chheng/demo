import { afterAll, beforeAll, describe, expect, it, jest } from '@jest/globals';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../app.module.js';
import { EntitlementService } from '../billing/entitlement.service.js';
import { distanceM } from '../candidates/spacing.js';
import { ApiExceptionFilter } from '../common/api-exception.filter.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { RunScorer } from './run-scorer.js';
import { RunWorker } from './run-worker.service.js';
process.env.WARMUP = 'false';
process.env.RATE_LIMIT_ENABLED = 'false';
process.env.RUN_WORKER_ENABLED = 'false';
const PASSWORD = 'correct horse battery';
const run = Date.now();
const email = (name) => `it-run-${name}-${run}@where2open.test`;
const names = ['a', 'b', 'c', 'd'];
describe('analysis runs: queue, worker, quota and notifications', () => {
    let app;
    let prisma;
    let worker;
    let entitlements;
    let districtId;
    const cookies = {};
    const ids = {};
    const api = () => request(app.getHttpServer());
    async function signUp(name) {
        const address = email(name);
        await api().post('/auth/register').send({ fullName: `Run ${name}`, email: address, password: PASSWORD, acceptTerms: true }).expect(202);
        const inbox = await api().get('/dev/inbox').query({ email: address }).expect(200);
        await api().post('/auth/verify-email').send({ token: new URL(inbox.body.items[0].link).searchParams.get('token') }).expect(200);
        const login = await api().post('/auth/login').send({ email: address, password: PASSWORD }).expect(200);
        cookies[name] = login.headers['set-cookie'][0].split(';')[0];
        ids[name] = login.body.user.id;
    }
    async function draft(user, complete = true) {
        const created = await api().post('/analysis-runs').set('Cookie', cookies[user]).send({ name: `Daun Penh cafe ${user}`, businessTypeId: 'specialty-cafe' }).expect(201);
        if (complete) {
            await api()
                .patch(`/analysis-runs/${created.body.id}`)
                .set('Cookie', cookies[user])
                .send({ step: 6, inputs: { targetCustomers: ['students'], area: { city: 'phnom-penh', districtId }, preferences: { radiusM: 1000 } } })
                .expect(200);
        }
        return created.body.id;
    }
    const getRun = async (user, id) => (await api().get(`/analysis-runs/${id}`).set('Cookie', cookies[user]).expect(200)).body;
    const used = async (user) => (await api().get('/me/subscription').set('Cookie', cookies[user]).expect(200)).body.usage.used;
    beforeAll(async () => {
        const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
        app = moduleRef.createNestApplication();
        app.useGlobalFilters(new ApiExceptionFilter());
        await app.init();
        prisma = app.get(PrismaService);
        worker = app.get(RunWorker);
        entitlements = app.get(EntitlementService);
        for (const name of names)
            await signUp(name);
        const areas = (await api().get('/areas').expect(200)).body;
        districtId = areas.districts.find((d) => d.name === 'Daun Penh').id;
    }, 120_000);
    afterAll(async () => {
        jest.restoreAllMocks();
        const userIds = Object.values(ids);
        const runs = await prisma.analysisRun.findMany({ where: { userId: { in: userIds } }, select: { id: true, discoverySearchId: true } });
        const runIds = runs.map((r) => r.id);
        const searchIds = runs.map((r) => r.discoverySearchId).filter((s) => !!s);
        await prisma.locationAnalysis.deleteMany({ where: { analysisRunId: { in: runIds } } });
        await prisma.candidateLocation.deleteMany({ where: { discoverySearchId: { in: searchIds } } });
        await prisma.discoverySearch.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.researchProject.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.analysisRun.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.businessProfile.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.subscriptionEvent.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.user.deleteMany({ where: { email: { in: names.map(email) } } });
        await prisma.devMail.deleteMany({ where: { toEmail: { in: names.map(email) } } });
        await app.close();
    });
    it('refuses an unfinished draft and a stranger, and does not touch the quota', async () => {
        const empty = await draft('a', false);
        const refused = await api().post(`/analysis-runs/${empty}/generate`).set('Cookie', cookies.a).expect(422);
        expect(refused.body.error.code).toBe('run_incomplete');
        expect(refused.body.error.details.missing).toContain('customers');
        expect(await used('a')).toBe(0);
        await api().post(`/analysis-runs/${empty}/generate`).set('Cookie', cookies.b).expect(404);
        await api().post(`/analysis-runs/${empty}/generate`).expect(401);
    });
    let doneRun;
    it('queues a run, reserves one unit, runs it to the end and commits the unit', async () => {
        doneRun = await draft('a');
        const queued = await api().post(`/analysis-runs/${doneRun}/generate`).set('Cookie', cookies.a).expect(202);
        expect(queued.body).toMatchObject({ status: 'queued', progress: 0 });
        expect(await used('a')).toBe(1);
        await api().post(`/analysis-runs/${doneRun}/generate`).set('Cookie', cookies.a).expect(409);
        await api().patch(`/analysis-runs/${doneRun}`).set('Cookie', cookies.a).send({ step: 2 }).expect(409);
        expect(await worker.runNext()).toBe(doneRun);
        const finished = await getRun('a', doneRun);
        expect(finished).toMatchObject({ status: 'done', progress: 100, stage: null, errorCode: null });
        expect(finished.bestScore).toBeGreaterThan(0);
        expect(finished.completedAt).not.toBeNull();
        expect(finished.summary.cells.kept).toBeGreaterThan(20);
        expect(finished.summary.cells.scored).toBeGreaterThan(0);
        expect(finished.summary.top).toBeGreaterThan(0);
        expect(finished.summary.top).toBeLessThanOrEqual(10);
        expect(['high', 'medium', 'low']).toContain(finished.summary.coverage);
        expect(await used('a')).toBe(1);
    }, 180_000);
    it('stores every scored cell for live re-ranking and ten well-spaced top sites', async () => {
        const cells = await prisma.runCell.findMany({ where: { runId: doneRun }, orderBy: { score: 'desc' } });
        const finished = await getRun('a', doneRun);
        expect(cells).toHaveLength(finished.summary.cells.total === 0 ? 0 : finished.summary.cells.kept);
        expect(cells.filter((c) => c.score !== null)).toHaveLength(finished.summary.cells.scored);
        const results = (await api().get(`/analysis-runs/${doneRun}/results`).set('Cookie', cookies.a).expect(200)).body;
        const sites = results.sites;
        expect(sites.length).toBe(finished.summary.top);
        expect(sites.map((s) => s.rank)).toEqual(sites.map((_, i) => i + 1));
        for (let i = 1; i < sites.length; i++)
            expect(sites[i].score).toBeLessThanOrEqual(sites[i - 1].score);
        for (let i = 0; i < sites.length; i++) {
            for (let j = i + 1; j < sites.length; j++)
                expect(distanceM(sites[i], sites[j])).toBeGreaterThanOrEqual(500);
        }
        expect(finished.bestScore).toBe(sites[0].score);
        const best = cells[0];
        expect(Math.abs(Math.round(best.score) - sites[0].score)).toBeLessThanOrEqual(1);
    });
    it('shows a run\'s analyses to its owner only', async () => {
        const results = (await api().get(`/analysis-runs/${doneRun}/results`).set('Cookie', cookies.a).expect(200)).body;
        const id = results.sites[0].analysisId;
        const mine = await api().get(`/analyses/${id}`).set('Cookie', cookies.a).expect(200);
        expect(mine.body.location).toBeDefined();
        await api().get(`/analyses/${id}`).expect(404);
        await api().get(`/analyses/${id}`).set('Cookie', cookies.b).expect(404);
        await api().get(`/analysis-runs/${doneRun}/results`).set('Cookie', cookies.b).expect(404);
        await api().post('/comparisons').send({ analysisIds: [id, results.sites[1].analysisId] }).expect((res) => expect([404, 422]).toContain(res.status));
    });
    it('notifies when a run is done, once, and only the owner can read or clear it', async () => {
        const list = (await api().get('/me/notifications').set('Cookie', cookies.a).expect(200)).body;
        expect(list.unread).toBe(1);
        expect(list.items[0]).toMatchObject({ type: 'run_done', runId: doneRun, read: false });
        expect((await api().get('/me/notifications').set('Cookie', cookies.b).expect(200)).body.items).toEqual([]);
        await api().post('/me/notifications/read').set('Cookie', cookies.b).send({}).expect(204);
        expect((await api().get('/me/notifications/unread-count').set('Cookie', cookies.a)).body.unread).toBe(1);
        await api().post('/me/notifications/read').set('Cookie', cookies.a).send({ ids: [list.items[0].id] }).expect(204);
        expect((await api().get('/me/notifications/unread-count').set('Cookie', cookies.a)).body.unread).toBe(0);
        await api().get('/me/notifications').expect(401);
    });
    it('gives the unit back and notifies when a run fails', async () => {
        const id = await draft('b');
        await api().post(`/analysis-runs/${id}/generate`).set('Cookie', cookies.b).expect(202);
        expect(await used('b')).toBe(1);
        jest.spyOn(app.get(RunScorer), 'scoreCells').mockRejectedValueOnce(new Error('boom: database exploded'));
        await worker.runNext();
        const failed = await getRun('b', id);
        expect(failed).toMatchObject({ status: 'failed', errorCode: 'internal_error' });
        expect(JSON.stringify(failed)).not.toContain('boom');
        expect(await used('b')).toBe(0);
        const list = (await api().get('/me/notifications').set('Cookie', cookies.b)).body;
        expect(list.items[0]).toMatchObject({ type: 'run_failed', runId: id });
    }, 120_000);
    it('cancels a queued run at once and frees the unit', async () => {
        const id = await draft('b');
        await api().post(`/analysis-runs/${id}/generate`).set('Cookie', cookies.b).expect(202);
        const cancelled = await api().post(`/analysis-runs/${id}/cancel`).set('Cookie', cookies.b).expect(200);
        expect(cancelled.body.status).toBe('cancelled');
        expect(await used('b')).toBe(0);
        expect(await worker.runNext()).toBeNull();
        await api().post(`/analysis-runs/${id}/cancel`).set('Cookie', cookies.b).expect(409);
        await api().post(`/analysis-runs/${id}/cancel`).set('Cookie', cookies.a).expect(404);
    });
    it('stops a running run at its next checkpoint and frees the unit', async () => {
        const id = await draft('b');
        await api().post(`/analysis-runs/${id}/generate`).set('Cookie', cookies.b).expect(202);
        jest.spyOn(app.get(RunScorer), 'scoreCells').mockImplementationOnce(async (_p, _t, _r, _d, hooks) => {
            await api().post(`/analysis-runs/${id}/cancel`).set('Cookie', cookies.b).expect(200);
            await hooks.onChunk(1, 2);
            throw new Error('should have stopped');
        });
        await worker.runNext();
        expect((await getRun('b', id)).status).toBe('cancelled');
        expect(await used('b')).toBe(0);
    }, 120_000);
    it('queues a stalled run once, then fails it and frees the unit', async () => {
        const id = await draft('c');
        await api().post(`/analysis-runs/${id}/generate`).set('Cookie', cookies.c).expect(202);
        const old = new Date(Date.now() - 10 * 60_000);
        await prisma.analysisRun.update({ where: { id }, data: { status: 'running', heartbeatAt: old, attempts: 1 } });
        await worker.reap();
        expect((await getRun('c', id)).status).toBe('queued');
        expect(await used('c')).toBe(1);
        await prisma.analysisRun.update({ where: { id }, data: { status: 'running', heartbeatAt: old, attempts: 2 } });
        await worker.reap();
        expect(await getRun('c', id)).toMatchObject({ status: 'failed', errorCode: 'stalled' });
        expect(await used('c')).toBe(0);
    });
    it('never gives one queued run to two workers', async () => {
        const first = await draft('c');
        const second = await draft('d');
        await api().post(`/analysis-runs/${first}/generate`).set('Cookie', cookies.c).expect(202);
        await api().post(`/analysis-runs/${second}/generate`).set('Cookie', cookies.d).expect(202);
        const claimed = await Promise.all([worker.runNext(), worker.runNext(), worker.runNext()]);
        expect(claimed.filter((c) => c !== null).sort()).toEqual([first, second].sort());
        expect((await getRun('c', first)).status).toBe('done');
        expect((await getRun('d', second)).status).toBe('done');
    }, 180_000);
    it('stops at the quota and leaves the draft alone', async () => {
        const id = await draft('d');
        const held = [];
        for (let i = 0; i < 4; i++)
            held.push(await entitlements.reserve(ids.d));
        const blocked = await api().post(`/analysis-runs/${id}/generate`).set('Cookie', cookies.d).expect(403);
        expect(blocked.body.error.code).toBe('quota_exceeded');
        expect((await getRun('d', id)).status).toBe('draft');
        for (const unit of held)
            await entitlements.release(unit);
    });
    it('warns once at 70% and once at 100% of the monthly quota', async () => {
        const notify = app.get(RunWorker).quotaNotices.bind(worker);
        const units = [];
        for (let i = 0; i < 4; i++)
            units.push(await entitlements.reserve(ids.b));
        await notify(ids.b);
        await notify(ids.b);
        units.push(await entitlements.reserve(ids.b));
        await notify(ids.b);
        await notify(ids.b);
        const types = (await prisma.notification.findMany({ where: { userId: ids.b, type: { in: ['quota_70', 'quota_90', 'quota_100'] } } })).map((n) => n.type).sort();
        expect(types).toEqual(['quota_100', 'quota_70']);
        for (const unit of units)
            await entitlements.release(unit);
    });
    it('copies a finished analysis into a new draft', async () => {
        const copy = await api().post(`/analysis-runs/${doneRun}/duplicate`).set('Cookie', cookies.a).expect(201);
        expect(copy.body).toMatchObject({ status: 'draft', step: 1, name: 'Daun Penh cafe a' });
        expect(copy.body.id).not.toBe(doneRun);
        expect(copy.body.inputs.area.districtId).toBe(districtId);
        await api().post(`/analysis-runs/${doneRun}/duplicate`).set('Cookie', cookies.b).expect(404);
    });
});
//# sourceMappingURL=run-worker.int-spec.js.map