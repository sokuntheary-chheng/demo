import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import { Test } from '@nestjs/testing';
import { MAX_REPORTS_PER_RUN, MAX_SHARES_PER_REPORT } from '@where2open/contracts';
import request from 'supertest';
import { AppModule } from '../app.module.js';
import { ApiExceptionFilter } from '../common/api-exception.filter.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { RunWorker } from '../runs/run-worker.service.js';
process.env.WARMUP = 'false';
process.env.RATE_LIMIT_ENABLED = 'false';
process.env.RUN_WORKER_ENABLED = 'false';
const PASSWORD = 'correct horse battery';
const run = Date.now();
const email = (name) => `it-rep-${name}-${run}@where2open.test`;
const names = ['a', 'b', 'c'];
describe('versioned reports, downloads and share links', () => {
    let app;
    let prisma;
    let runId;
    let siteIds;
    const cookies = {};
    const ids = {};
    const api = () => request(app.getHttpServer());
    const binary = (res, cb) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
    };
    async function signUp(name) {
        const address = email(name);
        await api().post('/auth/register').send({ fullName: `Rep ${name}`, email: address, password: PASSWORD, acceptTerms: true }).expect(202);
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
        for (const name of names)
            await signUp(name);
        const areas = (await api().get('/areas').expect(200)).body;
        const district = areas.districts.find((d) => d.name === 'Chamkar Mon').id;
        const created = await api().post('/analysis-runs').set('Cookie', cookies.a).send({ name: 'Reports run', businessTypeId: 'specialty-cafe' }).expect(201);
        runId = created.body.id;
        await api()
            .patch(`/analysis-runs/${runId}`)
            .set('Cookie', cookies.a)
            .send({ step: 6, inputs: { targetCustomers: ['students'], area: { city: 'phnom-penh', districtId: district }, preferences: { radiusM: 1000 } } })
            .expect(200);
        await api().post(`/analysis-runs/${runId}/generate`).set('Cookie', cookies.a).expect(202);
        await app.get(RunWorker).runNext();
        const results = (await api().get(`/analysis-runs/${runId}/results`).set('Cookie', cookies.a).expect(200)).body;
        siteIds = results.sites.map((s) => s.analysisId);
        await api().put(`/analyses/${siteIds[0]}/save`).set('Cookie', cookies.a).send({ note: 'my secret note about the landlord' }).expect(200);
    }, 240_000);
    afterAll(async () => {
        const userIds = Object.values(ids);
        const runs = await prisma.analysisRun.findMany({ where: { userId: { in: userIds } }, select: { id: true, discoverySearchId: true } });
        await prisma.report.deleteMany({ where: { userId: { in: userIds } } });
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
    let first;
    let second;
    it('makes a new version each time, only for a finished analysis, only for the owner', async () => {
        const one = await api().post(`/analysis-runs/${runId}/reports`).set('Cookie', cookies.a).expect(201);
        first = one.body.id;
        expect(one.body).toMatchObject({ version: 1, runId, runName: 'Reports run', activeShares: 0 });
        expect(one.body.siteCount).toBeGreaterThanOrEqual(3);
        const two = await api().post(`/analysis-runs/${runId}/reports`).set('Cookie', cookies.a).expect(201);
        second = two.body.id;
        expect(two.body.version).toBe(2);
        const list = (await api().get(`/analysis-runs/${runId}/reports`).set('Cookie', cookies.a).expect(200)).body.items;
        expect(list.map((r) => r.version)).toEqual([2, 1]);
        expect((await api().get('/me/reports').set('Cookie', cookies.a).expect(200)).body.items).toHaveLength(2);
        const draft = await api().post('/analysis-runs').set('Cookie', cookies.a).send({ name: 'Not done', businessTypeId: 'specialty-cafe' }).expect(201);
        expect((await api().post(`/analysis-runs/${draft.body.id}/reports`).set('Cookie', cookies.a).expect(409)).body.error.code).toBe('run_not_ready');
        await api().post(`/analysis-runs/${runId}/reports`).set('Cookie', cookies.b).expect(404);
        expect((await api().get('/me/reports').set('Cookie', cookies.b).expect(200)).body.items).toEqual([]);
        await api().post(`/analysis-runs/${runId}/reports`).expect(401);
    }, 120_000);
    it('freezes the numbers, the sources and the limits, and never includes private notes', async () => {
        const res = await api().get(`/reports/${first}`).set('Cookie', cookies.a).expect(200);
        const report = res.body;
        expect(report).toMatchObject({ schema: 1, version: 1, title: 'Reports run: report v1' });
        expect(report.business).toEqual({ name: 'Reports run', type: 'Specialty Café', description: null });
        expect(report.sites.map((s) => s.rank)).toEqual([...report.sites.map((s) => s.rank)].sort((x, y) => x - y));
        for (const site of report.sites) {
            expect(site.factors).toHaveLength(5);
            expect(site.catchments.map((c) => c.radiusM)).toEqual([500, 1000]);
            for (const f of site.factors)
                if (f.status === 'missing')
                    expect(f.score).toBeNull();
        }
        expect(report.sources.length).toBeGreaterThan(0);
        expect(report.limitations.length).toBeGreaterThan(3);
        const withArea = report.sites.filter((s) => s.area);
        expect(withArea.length).toBeGreaterThan(0);
        for (const s of withArea) {
            expect(s.area.name).toBeTruthy();
            expect(['High', 'Medium', 'Low']).toContain(s.area.coverage);
            expect(s.area.khanNote).toBeTruthy();
        }
        expect(report.areaSources?.map((p) => p.dataset)).toContain('sangkat_boundaries');
        expect(report.areaAttribution).toBeTruthy();
        expect(JSON.stringify(report)).not.toContain('secret note');
        await prisma.analysisRun.update({ where: { id: runId }, data: { name: 'Renamed later' } });
        await prisma.locationAnalysis.deleteMany({ where: { id: siteIds[siteIds.length - 1] } });
        const again = (await api().get(`/reports/${first}`).set('Cookie', cookies.a).expect(200)).body;
        expect(again).toEqual(report);
        await prisma.analysisRun.update({ where: { id: runId }, data: { name: 'Reports run' } });
        await api().get(`/reports/${first}`).set('Cookie', cookies.b).expect(404);
        await api().get(`/reports/${first}`).expect(401);
        await api().get('/reports/not-a-uuid').set('Cookie', cookies.a).expect(422);
    });
    it('downloads a CSV with one row per site and a PDF with a page per site', async () => {
        const report = (await api().get(`/reports/${first}`).set('Cookie', cookies.a)).body;
        const csv = await api().get(`/reports/${first}/csv`).set('Cookie', cookies.a).buffer(true).parse(binary).expect(200);
        expect(csv.headers['content-type']).toContain('text/csv');
        expect(csv.headers['content-disposition']).toMatch(/^attachment; filename="where2open-reports-run-v1\.csv"$/);
        const text = csv.body.toString('utf8');
        expect(text.charCodeAt(0)).toBe(0xfeff);
        const lines = text.slice(1).trim().split('\r\n');
        expect(lines).toHaveLength(1 + report.sites.length);
        expect(lines[0].split(',')).toHaveLength(34);
        expect(lines[0]).toContain('sangkat_population_model_estimate');
        const pdf = await api().get(`/reports/${first}/pdf`).set('Cookie', cookies.a).buffer(true).parse(binary).expect(200);
        expect(pdf.headers['content-type']).toBe('application/pdf');
        expect(pdf.headers['content-disposition']).toMatch(/^attachment; filename="where2open-reports-run-v1\.pdf"$/);
        const bytes = pdf.body;
        expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');
        expect(bytes.length).toBeGreaterThan(5_000);
        await api().get(`/reports/${first}/csv`).set('Cookie', cookies.b).expect(404);
        await api().get(`/reports/${first}/pdf`).set('Cookie', cookies.b).expect(404);
        await api().get(`/reports/${first}/pdf`).expect(401);
    });
    it('stops at the limit of reports for one analysis', async () => {
        const source = await prisma.report.findUniqueOrThrow({ where: { id: second } });
        const have = await prisma.report.count({ where: { runId } });
        await prisma.report.createMany({
            data: Array.from({ length: MAX_REPORTS_PER_RUN - have }, (_, i) => ({
                userId: ids.a,
                runId,
                version: 100 + i,
                title: 'filler',
                data: source.data,
            })),
        });
        expect((await api().post(`/analysis-runs/${runId}/reports`).set('Cookie', cookies.a).expect(409)).body.error.code).toBe('report_limit');
        await prisma.report.deleteMany({ where: { runId, title: 'filler' } });
    });
    let token;
    let shareId;
    it('keeps sharing for paid plans and says so on the free plan', async () => {
        const refused = await api().post(`/reports/${first}/shares`).set('Cookie', cookies.a).expect(403);
        expect(refused.body.error.code).toBe('plan_required');
        expect(await prisma.reportShare.count({ where: { reportId: first } })).toBe(0);
        const business = await prisma.plan.findUniqueOrThrow({ where: { code: 'business' } });
        await prisma.subscription.updateMany({ where: { userId: ids.a, status: 'active' }, data: { status: 'cancelled' } });
        await prisma.subscription.create({ data: { userId: ids.a, planId: business.id, status: 'active', expiresAt: new Date(Date.now() + 30 * 86_400_000) } });
        const created = await api().post(`/reports/${first}/shares`).set('Cookie', cookies.a).expect(201);
        token = created.body.token;
        shareId = created.body.id;
        expect(token.length).toBeGreaterThanOrEqual(40);
        expect(created.body.path).toBe(`/shared/${token}`);
        const stored = await prisma.reportShare.findUniqueOrThrow({ where: { id: shareId } });
        expect(stored.tokenHash).not.toContain(token);
        await api().post(`/reports/${first}/shares`).set('Cookie', cookies.b).expect(404);
        const mine = (await api().get(`/reports/${first}/shares`).set('Cookie', cookies.a).expect(200)).body.items;
        expect(mine).toHaveLength(1);
        expect(JSON.stringify(mine)).not.toContain(token);
        await api().get(`/reports/${first}/shares`).set('Cookie', cookies.b).expect(404);
    });
    it('lets a signed-in person read and download the shared report, and nobody else', async () => {
        await api().get(`/shared/${token}`).expect(401);
        await api().get(`/shared/${token}/pdf`).expect(401);
        await api().get('/shared/not-a-real-token-at-all-not-a-real-token').set('Cookie', cookies.b).expect(404);
        const view = await api().get(`/shared/${token}`).set('Cookie', cookies.b).expect(200);
        expect(view.body.sharedBy).toBe('Rep a');
        expect(view.body.report.version).toBe(1);
        expect(JSON.stringify(view.body)).not.toContain(email('a'));
        expect(JSON.stringify(view.body)).not.toContain('secret note');
        const pdf = await api().get(`/shared/${token}/pdf`).set('Cookie', cookies.c).buffer(true).parse(binary).expect(200);
        expect(pdf.body.subarray(0, 5).toString()).toBe('%PDF-');
        const shares = (await api().get(`/reports/${first}/shares`).set('Cookie', cookies.a).expect(200)).body.items;
        expect(shares[0].viewCount).toBe(1);
        expect(shares[0].lastViewedAt).not.toBeNull();
        await api().delete(`/reports/${first}`).set('Cookie', cookies.b).expect(404);
    });
    it('revokes a link at once, and caps the number of active links', async () => {
        await api().delete(`/reports/${first}/shares/${shareId}`).set('Cookie', cookies.b).expect(404);
        await api().delete(`/reports/${first}/shares/${shareId}`).set('Cookie', cookies.a).expect(204);
        await api().get(`/shared/${token}`).set('Cookie', cookies.b).expect(404);
        await api().delete(`/reports/${first}/shares/${shareId}`).set('Cookie', cookies.a).expect(404);
        for (let i = 0; i < MAX_SHARES_PER_REPORT; i++)
            await api().post(`/reports/${first}/shares`).set('Cookie', cookies.a).expect(201);
        expect((await api().post(`/reports/${first}/shares`).set('Cookie', cookies.a).expect(409)).body.error.code).toBe('share_limit');
    });
    it('deleting a report removes its links', async () => {
        const live = await prisma.reportShare.findFirstOrThrow({ where: { reportId: first, revokedAt: null } });
        expect(live).toBeTruthy();
        await api().delete(`/reports/${first}`).set('Cookie', cookies.a).expect(204);
        expect(await prisma.reportShare.count({ where: { reportId: first } })).toBe(0);
        await api().get(`/reports/${first}`).set('Cookie', cookies.a).expect(404);
        await api().delete(`/reports/${first}`).set('Cookie', cookies.a).expect(404);
        expect((await api().get('/me/reports').set('Cookie', cookies.a)).body.items).toHaveLength(1);
    });
});
//# sourceMappingURL=reports.int-spec.js.map