import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../app.module.js';
import { ApiExceptionFilter } from '../common/api-exception.filter.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { EntitlementService } from './entitlement.service.js';
import { SubscriptionLifecycleService } from './subscription-lifecycle.service.js';
process.env.WARMUP = 'false';
process.env.RUN_WORKER_ENABLED = 'false';
process.env.RATE_LIMIT_ENABLED = 'false';
const PASSWORD = 'correct horse battery';
const run = Date.now();
const names = ['u', 'v', 'w', 'admin', 'root'];
const email = (name) => `it-sub-${name}-${run}@where2open.test`;
const DAY = 86_400_000;
describe('subscription management', () => {
    let app;
    let prisma;
    let entitlements;
    let lifecycle;
    const cookies = {};
    const ids = {};
    const api = () => request(app.getHttpServer());
    const as = (name) => ({ Cookie: cookies[name] });
    const inDays = (n) => new Date(Date.now() + n * DAY).toISOString();
    async function signUp(name) {
        const address = email(name);
        await api().post('/auth/register').send({ fullName: `Sub ${name}`, email: address, password: PASSWORD, acceptTerms: true }).expect(202);
        const inbox = await api().get('/dev/inbox').query({ email: address }).expect(200);
        const token = new URL(inbox.body.items[0].link).searchParams.get('token');
        await api().post('/auth/verify-email').send({ token }).expect(200);
        const login = await api().post('/auth/login').send({ email: address, password: PASSWORD }).expect(200);
        cookies[name] = login.headers['set-cookie'][0].split(';')[0];
        ids[name] = login.body.user.id;
    }
    async function activeBusiness(name, days = 30, period = 'monthly') {
        const created = await api().post('/me/upgrade-requests').set(as(name)).send({ planCode: 'business', billingPeriod: period }).expect(201);
        await api().post(`/admin/upgrade-requests/${created.body.id}/approve`).set(as('admin')).send({ agreedPrice: 20, currency: 'USD' }).expect(204);
        await api().post(`/admin/upgrade-requests/${created.body.id}/activate`).set(as('admin')).send({ expiresAt: inDays(days), waivePayment: true, note: 'test' }).expect(204);
        return created.body.id;
    }
    beforeAll(async () => {
        const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
        app = moduleRef.createNestApplication();
        app.useGlobalFilters(new ApiExceptionFilter());
        await app.init();
        prisma = app.get(PrismaService);
        entitlements = app.get(EntitlementService);
        lifecycle = app.get(SubscriptionLifecycleService);
        for (const name of names)
            await signUp(name);
        await prisma.user.update({ where: { id: ids.admin }, data: { role: 'admin' } });
        await prisma.user.update({ where: { id: ids.root }, data: { role: 'super_admin' } });
    }, 120_000);
    afterAll(async () => {
        const userIds = Object.values(ids);
        await prisma.subscriptionEvent.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.auditEvent.deleteMany({ where: { actorId: { in: userIds } } });
        await prisma.user.deleteMany({ where: { email: { in: names.map(email) } } });
        await prisma.devMail.deleteMany({ where: { toEmail: { in: names.map(email) } } });
        await app.close();
    });
    it('lets only a super admin change plan prices and records the change', async () => {
        const before = await prisma.plan.findUniqueOrThrow({ where: { code: 'business' } });
        await api().patch('/admin/plan-config/business').set(as('admin')).send({ monthlyPrice: 10 }).expect(403);
        await api().patch('/admin/plan-config/business').set(as('u')).send({ monthlyPrice: 10 }).expect(403);
        await api().patch('/admin/plan-config/business').set(as('root')).send({ monthlyPrice: 10 }).expect(422);
        await api().patch('/admin/plan-config/free').set(as('root')).send({ monthlyPrice: 5, currency: 'USD' }).expect(422);
        await api().patch('/admin/plan-config/business').set(as('root')).send({ monthlyPrice: -1, currency: 'USD' }).expect(422);
        try {
            const res = await api().patch('/admin/plan-config/business').set(as('root')).send({ monthlyPrice: 10, yearlyPrice: 96, currency: 'USD' }).expect(200);
            expect(res.body.yearly).toEqual({ effectiveMonthly: 8, annualSavings: 24, discountPercent: 20 });
            const plans = await api().get('/plans').expect(200);
            expect(plans.body.items.find((p) => p.code === 'business')).toMatchObject({ monthlyPrice: 10, yearlyPrice: 96 });
            const audit = await prisma.auditEvent.findFirst({ where: { action: 'plan.updated', actorId: ids.root }, orderBy: { createdAt: 'desc' } });
            expect(audit?.details).toMatchObject({ code: 'business', after: { monthlyPrice: '10', yearlyPrice: '96' } });
            await api().patch('/admin/plan-config/business').set(as('root')).send({ yearlyPrice: 130 }).expect(200);
            const noDiscount = await api().get('/plans').expect(200);
            expect(noDiscount.body.items.find((p) => p.code === 'business').yearly).toBeNull();
        }
        finally {
            await prisma.plan.update({
                where: { code: 'business' },
                data: { monthlyPrice: before.monthlyPrice, yearlyPrice: before.yearlyPrice, currency: before.currency },
            });
        }
    });
    it('validates the request form and refuses impossible requests', async () => {
        const post = (body) => api().post('/me/upgrade-requests').set(as('u')).send(body);
        await post({ planCode: 'business' }).expect(422);
        await post({ type: 'enterprise_quote', planCode: 'business' }).expect(422);
        await post({ type: 'enterprise_quote', planCode: 'enterprise' }).expect(422);
        await post({ type: 'downgrade', planCode: 'free' }).expect(409);
        await post({ type: 'renewal', planCode: 'business', billingPeriod: 'monthly' }).expect(409);
        await post({ planCode: 'enterprise', userCount: 0 }).expect(422);
        await api().post('/me/upgrade-requests').send({ planCode: 'enterprise' }).expect(401);
    });
    it('does not activate on submit or approval, and needs a verified payment', async () => {
        const created = await api().post('/me/upgrade-requests').set(as('v')).send({ planCode: 'business', billingPeriod: 'yearly', organization: 'Cafe Co' }).expect(201);
        const id = created.body.id;
        await api().post('/me/upgrade-requests').set(as('v')).send({ planCode: 'business', billingPeriod: 'monthly' }).expect(409);
        expect((await api().get('/me/subscription').set(as('v')).expect(200)).body.plan.code).toBe('free');
        await api().post(`/admin/upgrade-requests/${id}/review`).set(as('admin')).send({ status: 'under_review', assignToMe: true, internalNote: 'Call first' }).expect(204);
        await api().post(`/admin/upgrade-requests/${id}/review`).set(as('admin')).send({ status: 'under_review' }).expect(409);
        await api().post(`/admin/upgrade-requests/${id}/approve`).set(as('admin')).send({ note: 'Terms agreed' }).expect(422);
        await api().post(`/admin/upgrade-requests/${id}/approve`).set(as('admin')).send({ agreedPrice: 96, currency: 'USD', note: 'Terms agreed' }).expect(204);
        await api().post(`/admin/upgrade-requests/${id}/review`).set(as('admin')).send({ status: 'awaiting_payment' }).expect(409);
        expect((await api().get('/me/subscription').set(as('v')).expect(200)).body.plan.code).toBe('free');
        await api().post(`/admin/upgrade-requests/${id}/activate`).set(as('admin')).send({ expiresAt: inDays(365) }).expect(409);
        await api().post('/admin/payments').set(as('u')).send({ requestId: id, amount: 96, currency: 'USD', method: 'bank_transfer' }).expect(403);
        await api().post('/admin/payments').set(as('admin')).send({ requestId: id, amount: 0, currency: 'USD', method: 'bank_transfer' }).expect(422);
        const payment = await api().post('/admin/payments').set(as('admin')).send({ requestId: id, amount: 96, currency: 'USD', method: 'bank_transfer', reference: 'TRX-1' }).expect(201);
        await api().post(`/admin/upgrade-requests/${id}/activate`).set(as('admin')).send({ expiresAt: inDays(365) }).expect(409);
        await api().post(`/admin/payments/${payment.body.id}/verify`).set(as('v')).send({ outcome: 'paid' }).expect(403);
        await api().post(`/admin/payments/${payment.body.id}/verify`).set(as('admin')).send({ outcome: 'paid' }).expect(403);
        await api().post(`/admin/payments/${payment.body.id}/verify`).set(as('root')).send({ outcome: 'paid' }).expect(204);
        await api().post(`/admin/payments/${payment.body.id}/verify`).set(as('root')).send({ outcome: 'paid' }).expect(409);
        await api().post(`/admin/upgrade-requests/${id}/activate`).set(as('admin')).send({}).expect(422);
        await api().post(`/admin/upgrade-requests/${id}/activate`).set(as('admin')).send({ expiresAt: inDays(365) }).expect(204);
        const view = (await api().get('/me/subscription').set(as('v')).expect(200)).body;
        expect(view).toMatchObject({ billingPeriod: 'yearly', agreedPrice: 96, currency: 'USD', paymentStatus: 'paid', status: 'active', cancelAtPeriodEnd: false });
        expect(view.plan.code).toBe('business');
        expect(view.pendingRequest).toBeNull();
        expect(view.requests[0].status).toBe('activated');
        const payments = (await api().get('/me/payments').set(as('v')).expect(200)).body.items;
        expect(payments).toHaveLength(1);
        expect(payments[0]).toMatchObject({ amount: 96, status: 'paid', reference: 'TRX-1' });
        expect(JSON.stringify(payments)).not.toMatch(/recordedBy|verifiedBy|note/);
        const types = (await prisma.notification.findMany({ where: { userId: ids.v } })).map((n) => n.type).sort();
        expect(types).toEqual(expect.arrayContaining(['sub_request_submitted', 'sub_request_under_review', 'sub_request_approved', 'sub_payment_awaiting_verification', 'sub_payment_verified', 'sub_activated']));
        const detail = (await api().get(`/me/upgrade-requests/${id}`).set(as('v')).expect(200)).body;
        expect(detail.timeline.map((e) => e.type)).toEqual(expect.arrayContaining(['request_submitted', 'request_approved', 'activated']));
        expect(JSON.stringify(detail)).not.toMatch(/Call first/);
    });
    it('keeps one user from seeing or touching another user\'s billing data', async () => {
        const id = (await prisma.upgradeRequest.findFirstOrThrow({ where: { userId: ids.v } })).id;
        await api().get(`/me/upgrade-requests/${id}`).set(as('w')).expect(404);
        await api().delete(`/me/upgrade-requests/${id}`).set(as('w')).expect(404);
        expect((await api().get('/me/payments').set(as('w')).expect(200)).body.items).toEqual([]);
        expect((await api().get('/me/subscription/history').set(as('w')).expect(200)).body.items).toEqual([]);
        await api().get('/admin/subscriptions').set(as('w')).expect(403);
        await api().get('/admin/subscriptions/overview').set(as('w')).expect(403);
        await api().put('/me/subscription/non-renewal').set(as('w')).send({ cancel: true }).expect(409);
    });
    it('cancels only requests that have not been decided', async () => {
        const created = await api().post('/me/upgrade-requests').set(as('w')).send({ type: 'enterprise_quote', planCode: 'enterprise', requirements: 'Large team' }).expect(201);
        await api().post(`/admin/upgrade-requests/${created.body.id}/review`).set(as('admin')).send({ status: 'awaiting_payment' }).expect(204);
        await api().delete(`/me/upgrade-requests/${created.body.id}`).set(as('w')).expect(204);
        await api().delete(`/me/upgrade-requests/${created.body.id}`).set(as('w')).expect(404);
        await api().post(`/admin/upgrade-requests/${created.body.id}/approve`).set(as('admin')).send({ agreedPrice: 1, currency: 'USD' }).expect(409);
        const again = await api().post('/me/upgrade-requests').set(as('w')).send({ type: 'enterprise_quote', planCode: 'enterprise', requirements: 'Large team' }).expect(201);
        await api().post(`/admin/upgrade-requests/${again.body.id}/approve`).set(as('admin')).send({ agreedPrice: 500, currency: 'USD' }).expect(204);
        await api().delete(`/me/upgrade-requests/${again.body.id}`).set(as('w')).expect(404);
        await api().post(`/admin/upgrade-requests/${again.body.id}/reject`).set(as('admin')).send({ note: 'Not now' }).expect(204);
    });
    it('lists requests with search, filters and paging for admins', async () => {
        const all = await api().get('/admin/upgrade-requests').query({ status: 'all', pageSize: 2 }).set(as('admin')).expect(200);
        expect(all.body.items.length).toBeLessThanOrEqual(2);
        expect(all.body.total).toBeGreaterThanOrEqual(3);
        const found = await api().get('/admin/upgrade-requests').query({ status: 'all', q: 'Cafe Co' }).set(as('admin')).expect(200);
        expect(found.body.items.map((r) => r.organization)).toContain('Cafe Co');
        await api().get('/admin/upgrade-requests').query({ status: 'bogus' }).set(as('admin')).expect(422);
        await api().get('/admin/upgrade-requests').query({ pageSize: 1000 }).set(as('admin')).expect(422);
        const overview = (await api().get('/admin/subscriptions/overview').set(as('admin')).expect(200)).body;
        expect(overview.business).toBeGreaterThanOrEqual(1);
        expect(overview.yearly).toBeGreaterThanOrEqual(1);
    });
    it('stays on the paid plan through the grace period, then returns to Free and keeps history', async () => {
        await activeBusiness('u', 30);
        await prisma.subscription.updateMany({
            where: { userId: ids.u, status: 'active' },
            data: { expiresAt: new Date(Date.now() - DAY), graceDays: 3 },
        });
        const grace = (await api().get('/me/subscription').set(as('u')).expect(200)).body;
        expect(grace).toMatchObject({ inGrace: true, status: 'active' });
        expect(grace.plan.code).toBe('business');
        await prisma.subscription.updateMany({ where: { userId: ids.u, status: 'active' }, data: { graceDays: 0 } });
        const lapsed = (await api().get('/me/subscription').set(as('u')).expect(200)).body;
        expect(lapsed.plan.code).toBe('free');
        expect(lapsed).toMatchObject({ status: 'expired', lapsed: { planCode: 'business', status: 'expired' } });
        const history = (await api().get('/me/subscription/history').set(as('u')).expect(200)).body.items;
        expect(history).toHaveLength(1);
        expect(history[0]).toMatchObject({ planCode: 'business', status: 'expired', agreedPrice: 20, currency: 'USD' });
        const renew = await api().post('/me/upgrade-requests').set(as('u')).send({ type: 'renewal', planCode: 'business', billingPeriod: 'monthly' }).expect(201);
        await api().post(`/admin/upgrade-requests/${renew.body.id}/approve`).set(as('admin')).send({ agreedPrice: 20, currency: 'USD' }).expect(204);
        await api().post(`/admin/upgrade-requests/${renew.body.id}/activate`).set(as('admin')).send({ expiresAt: inDays(30), waivePayment: true, note: 'renewal' }).expect(204);
        const after = (await api().get('/me/subscription/history').set(as('u')).expect(200)).body.items;
        expect(after).toHaveLength(2);
        expect(after.map((s) => s.status).sort()).toEqual(['active', 'expired']);
    });
    it('keeps a paid plan running after a non-renewal request, and can be withdrawn', async () => {
        await api().put('/me/subscription/non-renewal').set(as('u')).send({ cancel: true }).expect(204);
        const view = (await api().get('/me/subscription').set(as('u')).expect(200)).body;
        expect(view).toMatchObject({ cancelAtPeriodEnd: true, renewalDate: null });
        expect(view.plan.code).toBe('business');
        await api().put('/me/subscription/non-renewal').set(as('u')).send({ cancel: false }).expect(204);
        expect((await api().get('/me/subscription').set(as('u')).expect(200)).body.renewalDate).not.toBeNull();
    });
    it('suspends, reactivates and extends with a required note, all audited', async () => {
        const sub = await prisma.subscription.findFirstOrThrow({ where: { userId: ids.u, status: 'active' } });
        const act = (body) => api().post(`/admin/subscriptions/${sub.id}/action`).set(as('admin')).send(body);
        await act({ action: 'suspend' }).expect(422);
        await api().post(`/admin/subscriptions/${sub.id}/action`).set(as('u')).send({ action: 'suspend', note: 'x' }).expect(403);
        await act({ action: 'extend', expiresAt: inDays(1), note: 'earlier' }).expect(422);
        await act({ action: 'extend', expiresAt: inDays(60), note: 'goodwill' }).expect(204);
        await act({ action: 'suspend', note: 'unpaid' }).expect(204);
        await act({ action: 'suspend', note: 'again' }).expect(409);
        const suspended = (await api().get('/me/subscription').set(as('u')).expect(200)).body;
        expect(suspended).toMatchObject({ status: 'suspended' });
        expect(suspended.plan.code).toBe('free');
        await act({ action: 'reactivate', note: 'resolved' }).expect(204);
        expect((await api().get('/me/subscription').set(as('u')).expect(200)).body.plan.code).toBe('business');
        const events = (await api().get(`/admin/subscriptions/${sub.id}/events`).set(as('admin')).expect(200)).body.items.map((e) => e.type);
        expect(events).toEqual(expect.arrayContaining(['extended', 'suspended', 'reactivated']));
        const audited = await prisma.auditEvent.count({ where: { actorId: ids.admin, action: { startsWith: 'subscription.' } } });
        expect(audited).toBeGreaterThanOrEqual(4);
        await act({ action: 'expire', note: 'ended' }).expect(204);
        expect((await api().get('/me/subscription').set(as('u')).expect(200)).body.plan.code).toBe('free');
    });
    it('counts usage in the Phnom Penh month, reports its state and ignores retries', async () => {
        const first = await entitlements.reserve(ids.w, 'run-a');
        expect(await entitlements.reserve(ids.w, 'run-a')).toBe(first);
        const view = (await api().get('/me/subscription').set(as('w')).expect(200)).body;
        expect(view.usage).toMatchObject({ used: 1, quota: 5, remaining: 4, percent: 20, state: 'normal' });
        for (let i = 0; i < 3; i++)
            await entitlements.reserve(ids.w, `run-${i}`);
        expect((await api().get('/me/subscription').set(as('w')).expect(200)).body.usage.state).toBe('high');
        await entitlements.reserve(ids.w, 'run-last');
        const full = (await api().get('/me/subscription').set(as('w')).expect(200)).body;
        expect(full.usage).toMatchObject({ used: 5, remaining: 0, percent: 100, state: 'exhausted' });
        await expect(entitlements.reserve(ids.w, 'run-over')).rejects.toMatchObject({ response: { error: { code: 'quota_exceeded' } } });
        expect(await entitlements.reserve(ids.w, 'run-a')).toBe(first);
        await api().get('/me/subscription').set(as('w')).expect(200);
        await prisma.usageRecord.updateMany({ where: { userId: ids.w }, data: { createdAt: new Date(Date.now() - 62 * DAY) } });
        expect((await api().get('/me/subscription').set(as('w')).expect(200)).body.usage).toMatchObject({ used: 0, remaining: 5, state: 'normal' });
    });
    it('sends renewal and expiry reminders once, tells the user about grace, and expires lapsed plans without a visit', async () => {
        await activeBusiness('w', 60);
        const sub = await prisma.subscription.findFirstOrThrow({ where: { userId: ids.w, status: 'active' } });
        const types = async () => (await prisma.notification.findMany({ where: { userId: ids.w, type: { startsWith: 'sub_' } } })).map((n) => n.type);
        await lifecycle.runOnce(new Date(Date.now() - 30 * DAY));
        expect(await types()).not.toContain('sub_renewal_approaching');
        await prisma.subscription.update({ where: { id: sub.id }, data: { expiresAt: new Date(Date.now() + 10 * DAY) } });
        await lifecycle.runOnce();
        await lifecycle.runOnce();
        expect((await types()).filter((t) => t === 'sub_renewal_approaching')).toHaveLength(1);
        await prisma.subscription.update({ where: { id: sub.id }, data: { expiresAt: new Date(Date.now() + 2 * DAY) } });
        await lifecycle.runOnce();
        await lifecycle.runOnce();
        expect((await types()).filter((t) => t === 'sub_expiring_soon')).toHaveLength(1);
        await prisma.subscription.update({ where: { id: sub.id }, data: { cancelAtPeriodEnd: true, expiresAt: new Date(Date.now() + 10 * DAY) } });
        const before = (await types()).filter((t) => t === 'sub_renewal_approaching').length;
        await lifecycle.runOnce();
        expect((await types()).filter((t) => t === 'sub_renewal_approaching')).toHaveLength(before);
        await prisma.subscription.update({ where: { id: sub.id }, data: { cancelAtPeriodEnd: false, expiresAt: new Date(Date.now() - DAY), graceDays: 3 } });
        await lifecycle.runOnce();
        await lifecycle.runOnce();
        expect((await types()).filter((t) => t === 'sub_grace')).toHaveLength(1);
        expect((await prisma.subscription.findUniqueOrThrow({ where: { id: sub.id } })).status).toBe('active');
        await prisma.subscription.update({ where: { id: sub.id }, data: { graceDays: 0 } });
        await lifecycle.runOnce();
        await lifecycle.runOnce();
        expect((await prisma.subscription.findUniqueOrThrow({ where: { id: sub.id } })).status).toBe('expired');
        expect((await types()).filter((t) => t === 'sub_expired')).toHaveLength(1);
        expect((await api().get('/me/subscription').set(as('w')).expect(200)).body.plan.code).toBe('free');
    });
    it('lets a super admin verify a payment they recorded only with a reason, and audits it', async () => {
        const created = await api().post('/me/upgrade-requests').set(as('w')).send({ planCode: 'business', billingPeriod: 'monthly' }).expect(201);
        const id = created.body.id;
        await api().post(`/admin/upgrade-requests/${id}/approve`).set(as('admin')).send({ agreedPrice: 10, currency: 'USD' }).expect(204);
        const payment = await api().post('/admin/payments').set(as('root')).send({ requestId: id, amount: 10, currency: 'USD', method: 'cash' }).expect(201);
        await api().post(`/admin/payments/${payment.body.id}/verify`).set(as('root')).send({ outcome: 'paid' }).expect(422);
        await api().post(`/admin/payments/${payment.body.id}/verify`).set(as('root')).send({ outcome: 'paid', note: 'Only admin on duty' }).expect(204);
        const audit = await prisma.auditEvent.findFirst({ where: { action: 'payment.paid', targetId: payment.body.id } });
        expect(audit?.details).toMatchObject({ selfVerified: true });
        await api().post(`/admin/upgrade-requests/${id}/reject`).set(as('admin')).send({ note: 'test cleanup' }).expect(204);
    });
    it('limits a comparison to the plan size and lets an admin raise it', async () => {
        const analysisIds = [1, 2, 3, 4].map((n) => `00000000-0000-4000-8000-00000000000${n}`);
        const ask = (name) => api().post('/me/comparisons/preview').set(as(name)).send({ analysisIds });
        await ask('v').expect(403);
        expect((await ask('v')).body.error.code).toBe('compare_limit');
        await prisma.plan.update({ where: { code: 'business' }, data: { maxCompareSites: 5 } });
        try {
            const view = (await api().get('/me/subscription').set(as('v')).expect(200)).body;
            expect(view.plan.compareLimit).toBe(5);
            expect((await ask('v')).status).toBe(404);
        }
        finally {
            await prisma.plan.update({ where: { code: 'business' }, data: { maxCompareSites: null } });
        }
        expect((await api().get('/me/subscription').set(as('u')).expect(200)).body.plan.compareLimit).toBe(3);
    });
    it('removes paid entitlements at the end date even when the scheduled job has not run', async () => {
        const sub = await prisma.subscription.findFirstOrThrow({ where: { userId: ids.v, status: 'active', plan: { code: 'business' } } });
        const held = [];
        try {
            await prisma.subscription.update({ where: { id: sub.id }, data: { expiresAt: new Date(Date.now() - DAY), graceDays: 3 } });
            for (let i = 0; i < 7; i++)
                held.push(await entitlements.reserve(ids.v));
            const grace = (await api().get('/me/subscription').set(as('v')).expect(200)).body;
            expect(grace).toMatchObject({ inGrace: true });
            expect(grace.plan.code).toBe('business');
            await prisma.subscription.update({ where: { id: sub.id }, data: { graceDays: 0 } });
            expect((await prisma.subscription.findUniqueOrThrow({ where: { id: sub.id } })).status).toBe('active');
            await expect(entitlements.reserve(ids.v)).rejects.toMatchObject({ response: { error: { code: 'quota_exceeded' } } });
            const after = (await api().get('/me/subscription').set(as('v')).expect(200)).body;
            expect(after.plan.code).toBe('free');
            expect(after.usage.quota).toBe(5);
            expect(after).toMatchObject({ status: 'expired', lapsed: { planCode: 'business', status: 'expired' } });
            expect((await prisma.subscription.findUniqueOrThrow({ where: { id: sub.id } })).status).toBe('expired');
            expect(await prisma.subscription.count({ where: { userId: ids.v, status: 'active' } })).toBe(1);
            await lifecycle.runOnce();
            expect((await prisma.notification.findMany({ where: { userId: ids.v, type: 'sub_expired' } })).length).toBe(1);
        }
        finally {
            for (const unit of held)
                await entitlements.release(unit);
        }
    });
});
//# sourceMappingURL=subscription.int-spec.js.map