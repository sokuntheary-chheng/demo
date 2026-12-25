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
const email = (name) => `it-acct-${name}-${run}@where2open.test`;
const names = ['mover', 'taken', 'leaver', 'root', 'root2'];
const extraEmails = [email('moved'), email('root2-new')];
const emails = [...names.map(email), ...extraEmails];
describe('account: email change, export and deletion', () => {
    let app;
    let prisma;
    const cookies = {};
    const ids = {};
    const api = () => request(app.getHttpServer());
    const as = (name) => ({ Cookie: cookies[name] });
    async function signUp(name) {
        const address = email(name);
        await api().post('/auth/register').send({ fullName: `Acct ${name}`, email: address, password: PASSWORD, acceptTerms: true }).expect(202);
        const inbox = await api().get('/dev/inbox').query({ email: address }).expect(200);
        const token = new URL(inbox.body.items[0].link).searchParams.get('token');
        await api().post('/auth/verify-email').send({ token }).expect(200);
        const login = await api().post('/auth/login').send({ email: address, password: PASSWORD }).expect(200);
        cookies[name] = login.headers['set-cookie'][0].split(';')[0];
        ids[name] = login.body.user.id;
    }
    async function tokenFor(address) {
        const inbox = await api().get('/dev/inbox').query({ email: address }).expect(200);
        return new URL(inbox.body.items[0].link).searchParams.get('token');
    }
    beforeAll(async () => {
        const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
        app = moduleRef.createNestApplication();
        app.useGlobalFilters(new ApiExceptionFilter());
        await app.init();
        prisma = app.get(PrismaService);
        for (const name of names)
            await signUp(name);
        await prisma.user.updateMany({ where: { id: { in: [ids.root, ids.root2] } }, data: { role: 'super_admin' } });
    }, 120_000);
    afterAll(async () => {
        const all = Object.values(ids);
        await prisma.analysisRun.deleteMany({ where: { userId: { in: all } } });
        await prisma.businessProfile.deleteMany({ where: { userId: { in: all } } });
        await prisma.auditEvent.deleteMany({ where: { targetId: { in: all } } });
        await prisma.subscriptionEvent.deleteMany({ where: { userId: { in: all } } });
        await prisma.user.deleteMany({ where: { email: { in: emails } } });
        await prisma.devMail.deleteMany({ where: { toEmail: { in: emails } } });
        await app.close();
    });
    it('changes the email only after the new address is confirmed and signs every session out', async () => {
        await api().post('/me/email-change').send({ newEmail: email('moved'), password: PASSWORD }).expect(401);
        await api().post('/me/email-change').set(as('mover')).send({ newEmail: email('moved'), password: 'wrong password!!' }).expect(403);
        await api().post('/me/email-change').set(as('mover')).send({ newEmail: email('mover'), password: PASSWORD }).expect(422);
        await api().post('/me/email-change').set(as('mover')).send({ newEmail: 'not-an-email', password: PASSWORD }).expect(422);
        await api().post('/me/email-change').set(as('mover')).send({ newEmail: email('moved'), password: PASSWORD }).expect(202);
        expect((await api().get('/me').set(as('mover')).expect(200)).body.user.email).toBe(email('mover'));
        const token = await tokenFor(email('moved'));
        await api().post('/auth/confirm-email-change').send({ token }).expect(200);
        await api().post('/auth/confirm-email-change').send({ token }).expect(400);
        await api().get('/me').set(as('mover')).expect(401);
        await api().post('/auth/login').send({ email: email('mover'), password: PASSWORD }).expect(401);
        const login = await api().post('/auth/login').send({ email: email('moved'), password: PASSWORD }).expect(200);
        expect(login.body.user.id).toBe(ids.mover);
        cookies.mover = login.headers['set-cookie'][0].split(';')[0];
        const notice = await api().get('/dev/inbox').query({ email: email('mover') }).expect(200);
        expect(notice.body.items[0].subject).toMatch(/email was changed/i);
    });
    it('does not reveal that an address is taken and never moves an account onto it', async () => {
        const before = await prisma.devMail.count({ where: { toEmail: email('taken') } });
        await api().post('/me/email-change').set(as('mover')).send({ newEmail: email('taken'), password: PASSWORD }).expect(202);
        const mails = await api().get('/dev/inbox').query({ email: email('taken') }).expect(200);
        expect(mails.body.items.length).toBe(before + 1);
        expect(mails.body.items[0].link).not.toMatch(/confirm-email-change/);
        expect(await prisma.emailToken.count({ where: { userId: ids.mover, purpose: 'change_email', usedAt: null } })).toBe(0);
    });
    it('rejects an expired or wrong-purpose link', async () => {
        await api().post('/me/email-change').set(as('mover')).send({ newEmail: email('moved'), password: PASSWORD }).expect(422);
        await api().post('/me/email-change').set(as('mover')).send({ newEmail: email('root2-new'), password: PASSWORD }).expect(202);
        await prisma.emailToken.updateMany({ where: { userId: ids.mover, purpose: 'change_email', usedAt: null }, data: { expiresAt: new Date(Date.now() - 1000) } });
        await api().post('/auth/confirm-email-change').send({ token: await tokenFor(email('root2-new')) }).expect(400);
        await api().post('/auth/verify-email').send({ token: await tokenFor(email('root2-new')) }).expect(400);
    });
    it('exports the signed-in person data and nothing secret', async () => {
        await api().get('/me/export').expect(401);
        const created = await api().post('/analysis-runs').set(as('leaver')).send({ name: 'Export me', businessTypeId: 'specialty-cafe' }).expect(201);
        await api().post('/me/support').set(as('leaver')).send({ kind: 'feedback', subject: 'Export test', message: 'Checking the export file.' }).expect(201);
        const res = await api().get('/me/export').set(as('leaver')).expect(200);
        expect(res.headers['content-disposition']).toMatch(/attachment; filename="where2open-my-data\.json"/);
        expect(res.body.profile).toMatchObject({ id: ids.leaver, email: email('leaver') });
        expect(res.body.runs.map((r) => r.id)).toContain(created.body.id);
        expect(res.body.supportMessages).toHaveLength(1);
        expect(res.body.subscription.history[0].plan).toBe('free');
        const text = JSON.stringify(res.body);
        expect(text).not.toMatch(/passwordHash|password_hash|tokenHash|token_hash|scrypt/i);
        expect(text).not.toContain(email('taken'));
    });
    it('deletes an account only with the password, and removes every row it owned', async () => {
        await api().post('/me/delete').send({ password: PASSWORD, confirm: 'DELETE' }).expect(401);
        await api().post('/me/delete').set(as('leaver')).send({ password: 'wrong password!!', confirm: 'DELETE' }).expect(403);
        await api().post('/me/delete').set(as('leaver')).send({ password: PASSWORD, confirm: 'delete' }).expect(422);
        expect(await prisma.user.count({ where: { id: ids.leaver } })).toBe(1);
        await api().post('/me/delete').set(as('leaver')).send({ password: PASSWORD, confirm: 'DELETE' }).expect(204);
        const id = ids.leaver;
        const row = await prisma.user.findUniqueOrThrow({ where: { id } });
        expect(row.deletedAt).not.toBeNull();
        expect(row.isActive).toBe(false);
        expect(await prisma.subscription.count({ where: { userId: id } })).toBeGreaterThan(0);
        expect(await prisma.session.count({ where: { userId: id, revokedAt: null } })).toBe(0);
        await api().get('/me').set(as('leaver')).expect(401);
        await api().post('/auth/login').send({ email: email('leaver'), password: PASSWORD }).expect(401);
        const listed = await api().get('/admin/users').query({ q: email('leaver') }).set(as('root')).expect(200);
        expect(listed.body.items).toHaveLength(0);
        const deletedList = await api().get('/admin/users').query({ q: email('leaver'), status: 'deleted' }).set(as('root')).expect(200);
        expect(deletedList.body.items.map((u) => u.id)).toEqual([id]);
        expect((await api().get(`/admin/users/${id}`).set(as('root')).expect(200)).body.deleted).toBe(true);
        await api().post(`/admin/users/${id}/active`).set(as('root')).send({ active: true }).expect(404);
        await api().post(`/admin/users/${id}/restore`).set(as('leaver')).expect(401);
        await api().post(`/admin/users/${id}/restore`).set(as('mover')).expect(403);
        await api().post(`/admin/users/${id}/restore`).set(as('root')).expect(204);
        await api().post(`/admin/users/${id}/restore`).set(as('root')).expect(409);
        expect((await prisma.user.findUniqueOrThrow({ where: { id } })).deletedAt).toBeNull();
        await api().get('/me').set(as('leaver')).expect(401);
        await api().post('/auth/login').send({ email: email('leaver'), password: PASSWORD }).expect(200);
        expect(await prisma.auditEvent.count({ where: { action: 'user.restored', targetId: id } })).toBe(1);
        const audit = await prisma.auditEvent.findFirst({ where: { action: 'account.deleted', targetId: id } });
        expect(audit).not.toBeNull();
        expect(JSON.stringify(audit)).not.toContain(email('leaver'));
        expect(audit?.actorEmail).toBeNull();
    });
    it('keeps the last super admin from deleting their own account', async () => {
        const others = await prisma.user.count({ where: { role: 'super_admin', isActive: true, id: { notIn: [ids.root, ids.root2] } } });
        if (others === 0) {
            await prisma.user.update({ where: { id: ids.root2 }, data: { isActive: false } });
            await api().post('/me/delete').set(as('root')).send({ password: PASSWORD, confirm: 'DELETE' }).expect(409);
            expect(await prisma.user.count({ where: { id: ids.root } })).toBe(1);
            await prisma.user.update({ where: { id: ids.root2 }, data: { isActive: true } });
        }
        await api().post('/me/delete').set(as('root')).send({ password: PASSWORD, confirm: 'DELETE' }).expect(204);
        expect((await prisma.user.findUniqueOrThrow({ where: { id: ids.root } })).deletedAt).not.toBeNull();
    });
});
//# sourceMappingURL=account.int-spec.js.map