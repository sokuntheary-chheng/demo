import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../app.module.js';
import { ApiExceptionFilter } from '../common/api-exception.filter.js';
import { PrismaService } from '../prisma/prisma.service.js';
process.env.WARMUP = 'false';
process.env.RATE_LIMIT_ENABLED = 'false';
process.env.RUN_WORKER_ENABLED = 'false';
const PASSWORD = 'correct horse battery';
const run = Date.now();
const email = (name) => `it-admin-${name}-${run}@where2open.test`;
const names = ['user', 'other', 'admin', 'admin2', 'root'];
const emails = names.map(email);
describe('admin console and support', () => {
    let app;
    let prisma;
    const cookies = {};
    const ids = {};
    const api = () => request(app.getHttpServer());
    const as = (name) => ({ Cookie: cookies[name] });
    async function signUp(name) {
        const address = email(name);
        await api().post('/auth/register').send({ fullName: `Admin ${name}`, email: address, password: PASSWORD, acceptTerms: true }).expect(202);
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
        for (const name of names)
            await signUp(name);
        await prisma.user.update({ where: { id: ids.admin }, data: { role: 'admin' } });
        await prisma.user.update({ where: { id: ids.admin2 }, data: { role: 'admin' } });
        await prisma.user.update({ where: { id: ids.root }, data: { role: 'super_admin' } });
    }, 120_000);
    afterAll(async () => {
        const all = Object.values(ids);
        await prisma.analysisRun.deleteMany({ where: { userId: { in: all } } });
        await prisma.businessProfile.deleteMany({ where: { userId: { in: all } } });
        await prisma.auditEvent.deleteMany({ where: { OR: [{ actorId: { in: all } }, { targetId: { in: all } }] } });
        await prisma.subscriptionEvent.deleteMany({ where: { userId: { in: all } } });
        await prisma.user.deleteMany({ where: { email: { in: emails } } });
        await prisma.devMail.deleteMany({ where: { toEmail: { in: emails } } });
        await app.close();
    });
    it('keeps every admin endpoint away from ordinary users and signed-out visitors', async () => {
        for (const path of ['/admin/overview', '/admin/users', '/admin/plans', '/admin/usage', '/admin/jobs', '/admin/audit', '/admin/support', '/admin/business-types']) {
            await api().get(path).expect(401);
            await api().get(path).set(as('user')).expect(403);
        }
        await api().post(`/admin/users/${ids.other}/active`).set(as('user')).send({ active: false }).expect(403);
    });
    it('shows the overview and finds users by search, role and status', async () => {
        const overview = await api().get('/admin/overview').set(as('admin')).expect(200);
        expect(overview.body.users.total).toBeGreaterThanOrEqual(5);
        expect(overview.body.runs).toEqual(expect.objectContaining({ queued: expect.any(Number), running: expect.any(Number) }));
        const found = await api().get('/admin/users').query({ q: email('other') }).set(as('admin')).expect(200);
        expect(found.body.items).toHaveLength(1);
        expect(found.body.items[0]).toMatchObject({ id: ids.other, planCode: 'free', isActive: true, role: 'user' });
        expect(JSON.stringify(found.body)).not.toMatch(/passwordHash|password_hash/);
        const admins = await api().get('/admin/users').query({ q: `it-admin-`, role: 'admin' }).set(as('admin')).expect(200);
        expect(admins.body.items.map((u) => u.id).sort()).toEqual([ids.admin, ids.admin2].sort());
        const detail = await api().get(`/admin/users/${ids.other}`).set(as('admin')).expect(200);
        expect(detail.body).toMatchObject({ quota: 5, usedThisMonth: 0, activeSessions: 1 });
        await api().get('/admin/users/not-a-uuid').set(as('admin')).expect(422);
    });
    it('suspends a user, signs them out at once, blocks sign-in and reactivates, with an audit trail', async () => {
        await api().post(`/admin/users/${ids.other}/active`).set(as('admin')).send({ active: false, reason: 'abuse report' }).expect(204);
        await api().get('/me').set(as('other')).expect(401);
        await api().post('/auth/login').send({ email: email('other'), password: PASSWORD }).expect(401);
        await api().post(`/admin/users/${ids.other}/active`).set(as('admin')).send({ active: true }).expect(204);
        const login = await api().post('/auth/login').send({ email: email('other'), password: PASSWORD }).expect(200);
        cookies.other = login.headers['set-cookie'][0].split(';')[0];
        const log = await api().get('/admin/audit').query({ action: 'user.suspended' }).set(as('admin')).expect(200);
        const entry = log.body.items.find((e) => e.targetId === ids.other);
        expect(entry).toMatchObject({ actorEmail: email('admin'), details: { reason: 'abuse report' } });
        expect(JSON.stringify(entry)).not.toContain(email('other'));
    });
    it('stops admins from touching themselves, other admins, or roles', async () => {
        await api().post(`/admin/users/${ids.admin}/active`).set(as('admin')).send({ active: false }).expect(409);
        await api().post(`/admin/users/${ids.admin2}/active`).set(as('admin')).send({ active: false }).expect(403);
        await api().post(`/admin/users/${ids.other}/role`).set(as('admin')).send({ role: 'admin' }).expect(403);
        await api().post(`/admin/users/${ids.root}/role`).set(as('root')).send({ role: 'user' }).expect(409);
        await api().post(`/admin/users/${ids.admin2}/active`).set(as('root')).send({ active: false }).expect(204);
        await api().post(`/admin/users/${ids.admin2}/active`).set(as('root')).send({ active: true }).expect(204);
        await api().post(`/admin/users/${ids.other}/role`).set(as('root')).send({ role: 'admin' }).expect(204);
        expect((await prisma.user.findUniqueOrThrow({ where: { id: ids.other } })).role).toBe('admin');
        await api().post(`/admin/users/${ids.other}/role`).set(as('root')).send({ role: 'user' }).expect(204);
        await api().post(`/admin/users/${ids.other}/role`).set(as('root')).send({ role: 'owner' }).expect(422);
    });
    it('switches a business type on with a written note, as a preview, and back off, with an audit trail', async () => {
        await api().get('/admin/business-types').set(as('user')).expect(403);
        const list = await api().get('/admin/business-types').set(as('admin')).expect(200);
        const rows = list.body.items;
        expect(rows.some((r) => r.isActive && r.isTuned)).toBe(true);
        const target = rows.find((r) => !r.isActive && r.competitorPlaceTypes > 0 && r.driverPlaceTypes > 0);
        if (!target)
            throw new Error('the seed has no inactive, mapped business type to test with');
        await api().post(`/admin/business-types/${target.slug}/active`).set(as('user')).send({ active: true, note: 'x'.repeat(30) }).expect(403);
        await api().post(`/admin/business-types/${target.slug}/active`).set(as('admin')).send({ active: true }).expect(422);
        await api().post(`/admin/business-types/${target.slug}/active`).set(as('admin')).send({ active: true, note: 'too short' }).expect(422);
        await api().post('/admin/business-types/no-such-type/active').set(as('admin')).send({ active: true, note: 'x'.repeat(30) }).expect(404);
        const note = 'Checked 400 sample points: competitor set is not mostly cafes.';
        await api().post(`/admin/business-types/${target.slug}/active`).set(as('admin')).send({ active: true, note }).expect(204);
        const after = await api().get('/admin/business-types').set(as('admin')).expect(200);
        const row = after.body.items.find((r) => r.slug === target.slug);
        expect(row).toMatchObject({ isActive: true, isTuned: false, lastChange: { action: 'enabled', note } });
        const visible = await api().get('/business-types').expect(200);
        expect(visible.body.items.some((t) => t.id === target.slug)).toBe(true);
        const audit = await api().get('/admin/audit').query({ action: 'business_type.enabled' }).set(as('admin')).expect(200);
        expect(audit.body.items[0]).toMatchObject({ targetType: 'business_type', targetId: target.slug });
        await api().post(`/admin/business-types/${target.slug}/active`).set(as('admin')).send({ active: false }).expect(204);
        const off = await api().get('/admin/business-types').set(as('admin')).expect(200);
        expect(off.body.items.find((r) => r.slug === target.slug)).toMatchObject({ isActive: false, lastChange: { action: 'disabled' } });
    });
    it('never switches off the last hand-tuned type or the last available type', async () => {
        const list = await api().get('/admin/business-types').set(as('admin')).expect(200);
        const tuned = list.body.items.filter((r) => r.isActive && r.isTuned);
        expect(tuned.length).toBe(1);
        await api().post(`/admin/business-types/${tuned[0].slug}/active`).set(as('admin')).send({ active: false }).expect(409);
    });
    it('lists plans, and changes a quota only for a super admin through plan pricing', async () => {
        const plans = await api().get('/admin/plans').set(as('admin')).expect(200);
        expect(plans.body.items.map((p) => p.code)).toEqual(['free', 'business', 'enterprise']);
        expect(plans.body.items[0].activeSubscribers).toBeGreaterThanOrEqual(1);
        await api().put('/admin/plans/free/quota').set(as('root')).send({ monthlyAnalysisQuota: 7 }).expect(404);
        await api().patch('/admin/plan-config/free').set(as('admin')).send({ monthlyAnalysisQuota: 7 }).expect(403);
        const before = plans.body.items[0].monthlyAnalysisQuota;
        await api().patch('/admin/plan-config/free').set(as('root')).send({ monthlyAnalysisQuota: 7 }).expect(200);
        try {
            const detail = await api().get(`/admin/users/${ids.user}`).set(as('admin')).expect(200);
            expect(detail.body.quota).toBe(7);
        }
        finally {
            await api().patch('/admin/plan-config/free').set(as('root')).send({ monthlyAnalysisQuota: before }).expect(200);
        }
        await api().patch('/admin/plan-config/free').set(as('root')).send({ monthlyAnalysisQuota: -1 }).expect(422);
    });
    it('shows usage against the quota and watches and cancels jobs', async () => {
        const created = await api().post('/analysis-runs').set(as('user')).send({ name: 'Admin watch', businessTypeId: 'specialty-cafe' }).expect(201);
        const runId = created.body.id;
        const usage = await prisma.usageRecord.create({
            data: { userId: ids.user, kind: 'analysis_run', periodStart: new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1)) },
        });
        await prisma.analysisRun.update({ where: { id: runId }, data: { status: 'queued', usageRecordId: usage.id } });
        const usageRows = await api().get('/admin/usage').set(as('admin')).expect(200);
        expect(usageRows.body.items).toEqual(expect.arrayContaining([expect.objectContaining({ userId: ids.user, used: 1, quota: 5 })]));
        const active = await api().get('/admin/jobs').query({ filter: 'active' }).set(as('admin')).expect(200);
        expect(active.body.items).toEqual(expect.arrayContaining([expect.objectContaining({ id: runId, status: 'queued' })]));
        await api().get('/admin/jobs').query({ filter: 'weird' }).set(as('admin')).expect(422);
        await api().post(`/admin/jobs/${runId}/cancel`).set(as('admin')).expect(204);
        const after = await prisma.analysisRun.findUniqueOrThrow({ where: { id: runId } });
        expect(after.status).toBe('cancelled');
        expect((await prisma.usageRecord.findUniqueOrThrow({ where: { id: usage.id } })).status).toBe('released');
        await api().post(`/admin/jobs/${runId}/cancel`).set(as('admin')).expect(409);
        await api().post(`/admin/jobs/${ids.user}/cancel`).set(as('admin')).expect(404);
    });
    it('records upgrade decisions in the audit log', async () => {
        const asked = await api().post('/me/upgrade-requests').set(as('user')).send({ planCode: 'business', billingPeriod: 'monthly', message: 'Need more' }).expect(201);
        await api().post(`/admin/upgrade-requests/${asked.body.id}/reject`).set(as('admin')).send({ note: 'Not yet' }).expect(204);
        const log = await api().get('/admin/audit').query({ action: 'upgrade.rejected' }).set(as('admin')).expect(200);
        expect(log.body.items).toEqual(expect.arrayContaining([expect.objectContaining({ targetId: asked.body.id, actorEmail: email('admin') })]));
    });
    it('collects contact, data-error and feedback messages and lets an admin handle them', async () => {
        const error = await api()
            .post('/me/support')
            .set(as('user'))
            .send({ kind: 'data_error', subject: 'Cafe closed', message: 'The cafe near the market has closed down.', context: { place: 'Central Market' } })
            .expect(201);
        expect(error.body).toMatchObject({ kind: 'data_error', status: 'open' });
        const feedback = await api()
            .post('/me/support')
            .set(as('user'))
            .send({ kind: 'feedback', subject: 'Nice tool', message: 'The map is easy to follow.', rating: 5 })
            .expect(201);
        expect(feedback.body.rating).toBe(5);
        const contact = await api()
            .post('/me/support')
            .set(as('user'))
            .send({ kind: 'contact', subject: 'Question', message: 'How do I change my plan?', rating: 1 })
            .expect(201);
        expect(contact.body.rating).toBeNull();
        await api().post('/me/support').set(as('user')).send({ kind: 'contact', subject: 'x', message: 'short' }).expect(422);
        await api().post('/me/support').set(as('user')).send({ kind: 'bug', subject: 'Something', message: 'Not a valid kind here.' }).expect(422);
        await api().post('/me/support').send({ kind: 'contact', subject: 'Hello', message: 'Signed out visitor.' }).expect(401);
        const mine = await api().get('/me/support').set(as('user')).expect(200);
        expect(mine.body.items).toHaveLength(3);
        expect((await api().get('/me/support').set(as('other')).expect(200)).body.items).toHaveLength(0);
        const queue = await api().get('/admin/support').query({ status: 'open', kind: 'data_error' }).set(as('admin')).expect(200);
        const item = queue.body.items.find((m) => m.id === error.body.id);
        expect(item.user.email).toBe(email('user'));
        expect(item.context).toEqual({ place: 'Central Market' });
        await api().post(`/admin/support/${error.body.id}`).set(as('admin')).send({ status: 'resolved', adminNote: 'Removed from the map notes.' }).expect(204);
        const after = await api().get('/me/support').set(as('user')).expect(200);
        const handled = after.body.items.find((m) => m.id === error.body.id);
        expect(handled).toMatchObject({ status: 'resolved', adminNote: 'Removed from the map notes.' });
        expect(handled.handledAt).not.toBeNull();
        await api().post(`/admin/support/${error.body.id}`).set(as('user')).send({ status: 'open' }).expect(403);
        await api().post(`/admin/support/${error.body.id}`).set(as('admin')).send({ status: 'closed' }).expect(422);
    });
    it('limits how many messages one person can send in a day', async () => {
        for (let i = 0; i < 6; i++) {
            await api().post('/me/support').set(as('other')).send({ kind: 'feedback', subject: `Note ${i}`, message: 'A short note for the team.' }).expect(201);
        }
        for (let i = 0; i < 4; i++) {
            await prisma.supportMessage.create({ data: { userId: ids.other, kind: 'feedback', subject: `Seed ${i}`, message: 'Seeded for the daily limit.' } });
        }
        await api().post('/me/support').set(as('other')).send({ kind: 'contact', subject: 'One more', message: 'This should be refused.' }).expect(429);
    });
});
//# sourceMappingURL=admin.int-spec.js.map