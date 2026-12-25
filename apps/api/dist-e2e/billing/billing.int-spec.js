import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../app.module.js';
import { ApiExceptionFilter } from '../common/api-exception.filter.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { EntitlementService } from './entitlement.service.js';
process.env.WARMUP = 'false';
process.env.RATE_LIMIT_ENABLED = 'false';
const PASSWORD = 'correct horse battery';
const run = Date.now();
const email = (name) => `it-bill-${name}-${run}@where2open.test`;
const emails = ['a', 'b', 'c', 'admin'].map(email);
describe('billing and quotas', () => {
    let app;
    let prisma;
    let entitlements;
    const cookies = {};
    const ids = {};
    const api = () => request(app.getHttpServer());
    async function signUp(name) {
        const address = email(name);
        await api().post('/auth/register').send({ fullName: `Bill ${name}`, email: address, password: PASSWORD, acceptTerms: true }).expect(202);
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
        entitlements = app.get(EntitlementService);
        for (const name of ['a', 'b', 'c', 'admin'])
            await signUp(name);
        await prisma.user.update({ where: { id: ids.admin }, data: { role: 'admin' } });
    }, 120_000);
    afterAll(async () => {
        await prisma.subscriptionEvent.deleteMany({ where: { userId: { in: Object.values(ids) } } });
        await prisma.user.deleteMany({ where: { email: { in: emails } } });
        await prisma.devMail.deleteMany({ where: { toEmail: { in: emails } } });
        await app.close();
    });
    it('lists plans publicly with no invented prices', async () => {
        const res = await api().get('/plans').expect(200);
        expect(res.body.items.map((p) => p.code)).toEqual(['free', 'business', 'enterprise']);
        for (const plan of res.body.items)
            expect(plan).toMatchObject({ monthlyPrice: null, yearlyPrice: null, yearly: null });
    });
    it('puts every new account on Free with an empty meter', async () => {
        await api().get('/me/subscription').expect(401);
        const res = await api().get('/me/subscription').set('Cookie', cookies.a).expect(200);
        expect(res.body.plan.code).toBe('free');
        expect(res.body.usage).toMatchObject({ used: 0, quota: 5, remaining: 5 });
    });
    it('stops at the quota, frees a unit on release and keeps a committed one', async () => {
        const reserved = [];
        for (let i = 0; i < 5; i++)
            reserved.push(await entitlements.reserve(ids.a));
        await expect(entitlements.reserve(ids.a)).rejects.toMatchObject({ response: { error: { code: 'quota_exceeded' } } });
        expect(await entitlements.release(reserved[0])).toBe(true);
        expect(await entitlements.release(reserved[0])).toBe(false);
        expect(await entitlements.commit(reserved[1])).toBe(true);
        expect(await entitlements.release(reserved[1])).toBe(false);
        await entitlements.reserve(ids.a);
        await expect(entitlements.reserve(ids.a)).rejects.toMatchObject({ response: { error: { code: 'quota_exceeded' } } });
        const res = await api().get('/me/subscription').set('Cookie', cookies.a).expect(200);
        expect(res.body.usage).toMatchObject({ used: 5, remaining: 0 });
    });
    it('never lets parallel requests exceed the quota', async () => {
        const results = await Promise.allSettled(Array.from({ length: 12 }, () => entitlements.reserve(ids.b)));
        expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(5);
        expect(results.filter((r) => r.status === 'rejected')).toHaveLength(7);
    });
    it('keeps users apart and refuses admin routes to normal users', async () => {
        await api().get('/admin/upgrade-requests').set('Cookie', cookies.a).expect(403);
        await api().get('/admin/upgrade-requests').expect(401);
        const other = await api().get('/me/subscription').set('Cookie', cookies.c).expect(200);
        expect(other.body.usage.used).toBe(0);
    });
    it('runs the upgrade request from request to approval', async () => {
        const created = await api().post('/me/upgrade-requests').set('Cookie', cookies.a).send({ planCode: 'business', billingPeriod: 'monthly', message: 'More sites' }).expect(201);
        await api().post('/me/upgrade-requests').set('Cookie', cookies.a).send({ planCode: 'business', billingPeriod: 'monthly' }).expect(409);
        await api().post('/me/upgrade-requests').set('Cookie', cookies.a).send({ planCode: 'business' }).expect(422);
        await api().post('/me/upgrade-requests').set('Cookie', cookies.a).send({ planCode: 'nope' }).expect(422);
        await api().delete(`/me/upgrade-requests/${created.body.id}`).set('Cookie', cookies.c).expect(404);
        const queue = await api().get('/admin/upgrade-requests').set('Cookie', cookies.admin).expect(200);
        const entry = queue.body.items.find((r) => r.id === created.body.id);
        expect(entry).toMatchObject({ planCode: 'business', currentPlanCode: 'free', user: { email: email('a') } });
        const soon = new Date(Date.now() + 30 * 86_400_000).toISOString();
        const id = created.body.id;
        await api().post(`/admin/upgrade-requests/${id}/approve`).set('Cookie', cookies.a).send({}).expect(403);
        await api().post(`/admin/upgrade-requests/${id}/approve`).set('Cookie', cookies.admin).send({}).expect(422);
        await api().post(`/admin/upgrade-requests/${id}/approve`).set('Cookie', cookies.admin).send({ agreedPrice: 10, currency: 'USD', note: 'Agreed by phone' }).expect(204);
        await api().post(`/admin/upgrade-requests/${id}/approve`).set('Cookie', cookies.admin).send({ agreedPrice: 10, currency: 'USD' }).expect(409);
        const approved = await api().get('/me/subscription').set('Cookie', cookies.a).expect(200);
        expect(approved.body.plan.code).toBe('free');
        await api().post(`/admin/upgrade-requests/${id}/activate`).set('Cookie', cookies.admin).send({ expiresAt: soon }).expect(409);
        await api().post(`/admin/upgrade-requests/${id}/activate`).set('Cookie', cookies.admin).send({ expiresAt: soon, waivePayment: true, note: 'Paid by transfer' }).expect(204);
        await api().post(`/admin/upgrade-requests/${id}/activate`).set('Cookie', cookies.admin).send({ expiresAt: soon, waivePayment: true, note: 'again' }).expect(409);
        const after = await api().get('/me/subscription').set('Cookie', cookies.a).expect(200);
        expect(after.body.plan.code).toBe('business');
        expect(after.body.usage).toMatchObject({ quota: 100, remaining: 95 });
        expect(after.body.pendingRequest).toBeNull();
        const events = await prisma.subscriptionEvent.findMany({ where: { userId: ids.a, type: 'activated' } });
        expect(events).toHaveLength(1);
        expect(events[0].actorId).toBe(ids.admin);
    });
    it('returns to Free when a paid plan lapses', async () => {
        await prisma.subscription.updateMany({ where: { userId: ids.a, status: 'active' }, data: { expiresAt: new Date(Date.now() - 1000) } });
        const res = await api().get('/me/subscription').set('Cookie', cookies.a).expect(200);
        expect(res.body.plan.code).toBe('free');
        expect(res.body.status).toBe('expired');
        const active = await prisma.subscription.count({ where: { userId: ids.a, status: 'active' } });
        expect(active).toBe(1);
    });
    it('rejects with a note and lets the user cancel a pending request', async () => {
        const created = await api().post('/me/upgrade-requests').set('Cookie', cookies.c).send({ type: 'enterprise_quote', planCode: 'enterprise', requirements: 'Ten users, own data' }).expect(201);
        await api().post(`/admin/upgrade-requests/${created.body.id}/reject`).set('Cookie', cookies.admin).send({}).expect(422);
        await api().post(`/admin/upgrade-requests/${created.body.id}/reject`).set('Cookie', cookies.admin).send({ note: 'Please contact us first' }).expect(204);
        const view = await api().get('/me/subscription').set('Cookie', cookies.c).expect(200);
        expect(view.body.requests[0]).toMatchObject({ status: 'rejected', decisionNote: 'Please contact us first' });
        expect(view.body.plan.code).toBe('free');
        const again = await api().post('/me/upgrade-requests').set('Cookie', cookies.c).send({ planCode: 'business', billingPeriod: 'yearly' }).expect(201);
        await api().delete(`/me/upgrade-requests/${again.body.id}`).set('Cookie', cookies.c).expect(204);
    });
});
//# sourceMappingURL=billing.int-spec.js.map