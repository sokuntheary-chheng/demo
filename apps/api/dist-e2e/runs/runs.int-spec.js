import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import { Test } from '@nestjs/testing';
import { MAX_DRAFTS } from '@where2open/contracts';
import request from 'supertest';
import { AppModule } from '../app.module.js';
import { ApiExceptionFilter } from '../common/api-exception.filter.js';
import { PrismaService } from '../prisma/prisma.service.js';
process.env.WARMUP = 'false';
process.env.RATE_LIMIT_ENABLED = 'false';
const PASSWORD = 'correct horse battery';
const run = Date.now();
const email = (name) => `it-runs-${name}-${run}@where2open.test`;
const emails = ['a', 'b', 'c'].map(email);
describe('analysis runs and drafts', () => {
    let app;
    let prisma;
    const cookies = {};
    const ids = {};
    const api = () => request(app.getHttpServer());
    async function signUp(name) {
        const address = email(name);
        await api().post('/auth/register').send({ fullName: `Runs ${name}`, email: address, password: PASSWORD, acceptTerms: true }).expect(202);
        const inbox = await api().get('/dev/inbox').query({ email: address }).expect(200);
        const token = new URL(inbox.body.items[0].link).searchParams.get('token');
        await api().post('/auth/verify-email').send({ token }).expect(200);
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
        for (const name of ['a', 'b', 'c'])
            await signUp(name);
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
    it('lists the city and its districts without signing in', async () => {
        const res = await api().get('/areas').expect(200);
        expect(res.body.city.name).toBe('Phnom Penh');
        expect(res.body.districts).toHaveLength(14);
    });
    it('requires a session for drafts and businesses', async () => {
        await api().get('/analysis-runs').expect(401);
        await api().post('/analysis-runs').send({ name: 'x', businessTypeId: 'specialty-cafe' }).expect(401);
        await api().get('/businesses').expect(401);
    });
    it('creates a draft with its business and rejects bad input', async () => {
        await api().post('/analysis-runs').set('Cookie', cookies.a).send({ name: 'Cafe', businessTypeId: 'no-such-type' }).expect(404);
        const inactive = await api().post('/analysis-runs').set('Cookie', cookies.a).send({ name: 'Bread', businessTypeId: 'bakery' }).expect(422);
        expect(inactive.body.error.code).toBe('business_type_inactive');
        const created = await api().post('/analysis-runs').set('Cookie', cookies.a).send({ name: ' Riverside Cafe ', businessTypeId: 'specialty-cafe' }).expect(201);
        expect(created.body).toMatchObject({ name: 'Riverside Cafe', status: 'draft', step: 1, businessTypeId: 'specialty-cafe', inputs: {} });
        const businesses = await api().get('/businesses').set('Cookie', cookies.a).expect(200);
        expect(businesses.body.items.map((b) => b.id)).toContain(created.body.businessId);
    });
    it('autosaves each step without losing the others and keeps the business in step', async () => {
        const list = await api().get('/analysis-runs').set('Cookie', cookies.a).expect(200);
        const id = list.body.items[0].id;
        await api().patch(`/analysis-runs/${id}`).set('Cookie', cookies.a).send({ step: 2, inputs: { targetCustomers: ['Students', 'Office workers'] } }).expect(200);
        const saved = await api().patch(`/analysis-runs/${id}`).set('Cookie', cookies.a).send({ step: 3, inputs: { budget: { min: 5000, max: 20000, currency: 'USD' } } }).expect(200);
        expect(saved.body.step).toBe(3);
        expect(saved.body.inputs).toMatchObject({ targetCustomers: ['Students', 'Office workers'], budget: { min: 5000, max: 20000, currency: 'USD' } });
        const business = await prisma.businessProfile.findUniqueOrThrow({ where: { id: saved.body.businessId } });
        expect(business.targetCustomers).toEqual(['Students', 'Office workers']);
        expect(Number(business.budgetMax)).toBe(20000);
        await api().patch(`/analysis-runs/${id}`).set('Cookie', cookies.a).send({ name: 'Riverside Coffee' }).expect(200);
        expect((await prisma.businessProfile.findUniqueOrThrow({ where: { id: saved.body.businessId } })).name).toBe('Riverside Coffee');
    });
    it('validates every section of a patch', async () => {
        const id = (await api().get('/analysis-runs').set('Cookie', cookies.a)).body.items[0].id;
        const send = (body) => api().patch(`/analysis-runs/${id}`).set('Cookie', cookies.a).send(body);
        await send({}).expect(422);
        await send({ step: 9 }).expect(422);
        await send({ inputs: { budget: { min: 9000, max: 1000 } } }).expect(422);
        await send({ inputs: { area: { city: 'siem-reap' } } }).expect(422);
        await send({ inputs: { preferences: { radiusM: 777 } } }).expect(422);
        await api().patch('/analysis-runs/not-a-uuid').set('Cookie', cookies.a).send({ step: 2 }).expect(422);
        const districts = (await api().get('/areas')).body.districts;
        await send({ inputs: { area: { city: 'phnom-penh', districtId: districts[0].id }, preferences: { radiusM: 1000, note: 'Near a school' } } }).expect(200);
    });
    it('keeps accounts apart', async () => {
        const mine = (await api().get('/analysis-runs').set('Cookie', cookies.a)).body.items[0];
        expect((await api().get('/analysis-runs').set('Cookie', cookies.b).expect(200)).body.items).toEqual([]);
        await api().get(`/analysis-runs/${mine.id}`).set('Cookie', cookies.b).expect(404);
        await api().patch(`/analysis-runs/${mine.id}`).set('Cookie', cookies.b).send({ step: 2 }).expect(404);
        await api().delete(`/analysis-runs/${mine.id}`).set('Cookie', cookies.b).expect(404);
        await api().post('/analysis-runs').set('Cookie', cookies.b).send({ name: 'Steal', businessTypeId: 'specialty-cafe', businessId: mine.businessId }).expect(404);
        expect((await api().get('/businesses').set('Cookie', cookies.b)).body.items).toEqual([]);
        await api().get(`/analysis-runs/${mine.id}`).set('Cookie', cookies.a).expect(200);
    });
    it('reuses one of your own businesses and checks its type', async () => {
        const mine = (await api().get('/analysis-runs').set('Cookie', cookies.a)).body.items[0];
        const second = await api().post('/analysis-runs').set('Cookie', cookies.a).send({ name: 'Riverside, second site', businessTypeId: 'specialty-cafe', businessId: mine.businessId }).expect(201);
        expect(second.body.businessId).toBe(mine.businessId);
        await api().post('/analysis-runs').set('Cookie', cookies.a).send({ name: 'Wrong type', businessTypeId: 'pharmacy', businessId: mine.businessId }).expect((res) => {
            expect([404, 422]).toContain(res.status);
        });
    });
    it('filters, searches and sorts the list', async () => {
        const byName = await api().get('/analysis-runs').query({ sort: 'name' }).set('Cookie', cookies.a).expect(200);
        const names = byName.body.items.map((r) => r.name);
        expect(names).toEqual([...names].sort((x, y) => x.localeCompare(y)));
        const found = await api().get('/analysis-runs').query({ q: 'second' }).set('Cookie', cookies.a).expect(200);
        expect(found.body.items).toHaveLength(1);
        expect((await api().get('/analysis-runs').query({ status: 'done' }).set('Cookie', cookies.a)).body.items).toEqual([]);
        await api().get('/analysis-runs').query({ status: 'bogus' }).set('Cookie', cookies.a).expect(422);
    });
    it('only edits drafts, and deletes softly unless the run is active', async () => {
        const created = await api().post('/analysis-runs').set('Cookie', cookies.c).send({ name: 'Locked', businessTypeId: 'specialty-cafe' }).expect(201);
        await prisma.analysisRun.update({ where: { id: created.body.id }, data: { status: 'running' } });
        await api().patch(`/analysis-runs/${created.body.id}`).set('Cookie', cookies.c).send({ step: 2 }).expect(409);
        await api().delete(`/analysis-runs/${created.body.id}`).set('Cookie', cookies.c).expect(409);
        await prisma.analysisRun.update({ where: { id: created.body.id }, data: { status: 'done' } });
        await api().delete(`/analysis-runs/${created.body.id}`).set('Cookie', cookies.c).expect(204);
        await api().get(`/analysis-runs/${created.body.id}`).set('Cookie', cookies.c).expect(404);
        expect(await prisma.analysisRun.count({ where: { id: created.body.id } })).toBe(1);
    });
    it('caps the number of drafts per account', async () => {
        const first = await api().post('/analysis-runs').set('Cookie', cookies.b).send({ name: 'Cap 1', businessTypeId: 'specialty-cafe' }).expect(201);
        await prisma.analysisRun.createMany({
            data: Array.from({ length: MAX_DRAFTS - 1 }, (_, i) => ({ userId: ids.b, businessProfileId: first.body.businessId, name: `Cap ${i + 2}` })),
        });
        const blocked = await api().post('/analysis-runs').set('Cookie', cookies.b).send({ name: 'One too many', businessTypeId: 'specialty-cafe' }).expect(403);
        expect(blocked.body.error.code).toBe('draft_limit');
    });
    it('names a draft after its business type when the name is left empty and keeps the optional description', async () => {
        const blank = await api().post('/analysis-runs').set('Cookie', cookies.a).send({ name: ' ', businessTypeId: 'specialty-cafe', description: ' A quiet cafe for students ' }).expect(201);
        expect(blank.body.name).toBe('Specialty Café analysis');
        const business = await prisma.businessProfile.findUniqueOrThrow({ where: { id: blank.body.businessId } });
        expect(business).toMatchObject({ name: 'Specialty Café analysis', description: 'A quiet cafe for students' });
        const unnamed = await api().post('/analysis-runs').set('Cookie', cookies.a).send({ businessTypeId: 'restaurant' }).expect(201);
        expect(unnamed.body).toMatchObject({ name: 'Restaurant analysis', businessTypeId: 'restaurant' });
        expect((await prisma.businessProfile.findUniqueOrThrow({ where: { id: unnamed.body.businessId } })).description).toBeNull();
        await api().post('/analysis-runs').set('Cookie', cookies.a).send({ businessTypeId: 'specialty-cafe', description: 'x'.repeat(1001) }).expect(422);
        await api().delete(`/analysis-runs/${blank.body.id}`).set('Cookie', cookies.a).expect(204);
        await api().delete(`/analysis-runs/${unnamed.body.id}`).set('Cookie', cookies.a).expect(204);
    });
});
//# sourceMappingURL=runs.int-spec.js.map