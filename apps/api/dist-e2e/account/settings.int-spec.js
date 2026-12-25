import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../app.module.js';
import { ApiExceptionFilter } from '../common/api-exception.filter.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
process.env.WARMUP = 'false';
process.env.RATE_LIMIT_ENABLED = 'false';
process.env.RUN_WORKER_ENABLED = 'false';
const PASSWORD = 'correct horse battery';
const run = Date.now();
const email = (name) => `it-set-${name}-${run}@where2open.test`;
const names = ['ann', 'bob', 'gone'];
const extraEmails = [email('ann-new'), email('bob-new')];
describe('settings: profile, preferences, password, email, sessions, notifications, export, delete', () => {
    let app;
    let prisma;
    let notifications;
    const cookies = {};
    const ids = {};
    const api = () => request(app.getHttpServer());
    const as = (name) => ({ Cookie: cookies[name] });
    async function inboxToken(address) {
        const inbox = await api().get('/dev/inbox').query({ email: address }).expect(200);
        return new URL(inbox.body.items[0].link).searchParams.get('token');
    }
    async function login(address) {
        const res = await api().post('/auth/login').send({ email: address, password: PASSWORD }).expect(200);
        return { cookie: res.headers['set-cookie'][0].split(';')[0], id: res.body.user.id };
    }
    async function signUp(name) {
        const address = email(name);
        await api().post('/auth/register').send({ fullName: `Set ${name}`, email: address, password: PASSWORD, acceptTerms: true }).expect(202);
        await api().post('/auth/verify-email').send({ token: await inboxToken(address) }).expect(200);
        const session = await login(address);
        cookies[name] = session.cookie;
        ids[name] = session.id;
    }
    beforeAll(async () => {
        const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
        app = moduleRef.createNestApplication();
        app.useGlobalFilters(new ApiExceptionFilter());
        await app.init();
        prisma = app.get(PrismaService);
        notifications = app.get(NotificationsService, { strict: false });
        for (const name of names)
            await signUp(name);
    }, 120_000);
    afterAll(async () => {
        const all = Object.values(ids);
        await prisma.auditEvent.deleteMany({ where: { targetId: { in: all } } });
        await prisma.subscriptionEvent.deleteMany({ where: { userId: { in: all } } });
        await prisma.user.deleteMany({ where: { email: { in: [...names.map(email), ...extraEmails] } } });
        await prisma.devMail.deleteMany({ where: { toEmail: { in: [...names.map(email), ...extraEmails] } } });
        await app.close();
    });
    describe('authorization', () => {
        const calls = [
            ['get', '/me/security-activity'],
            ['get', '/me/email-change'],
            ['post', '/me/email-change/resend'],
            ['delete', '/me/email-change'],
            ['post', '/me/sessions/revoke-others'],
            ['put', '/me/preferences'],
            ['get', '/me/notifications/preferences'],
            ['put', '/me/notifications/preferences'],
            ['get', '/me/export'],
            ['post', '/me/delete'],
        ];
        it.each(calls)('%s %s rejects an anonymous request', async (method, path) => {
            const res = await api()[method](path);
            expect(res.status).toBe(401);
        });
    });
    describe('profile and display preferences', () => {
        it('defaults to Phnom Penh time and day-first dates', async () => {
            const me = await api().get('/me').set(as('ann')).expect(200);
            expect(me.body.user).toMatchObject({ timezone: 'Asia/Phnom_Penh', dateFormat: 'dmy' });
        });
        it('saves name, language and timezone together and returns them after a fresh read', async () => {
            const res = await api()
                .put('/me/profile')
                .set(as('ann'))
                .send({ fullName: '  Ann Lee  ', language: 'km', timezone: 'Asia/Tokyo' })
                .expect(200);
            expect(res.body.user).toMatchObject({ fullName: 'Ann Lee', language: 'km', timezone: 'Asia/Tokyo' });
            const me = await api().get('/me').set(as('ann')).expect(200);
            expect(me.body.user).toMatchObject({ fullName: 'Ann Lee', language: 'km', timezone: 'Asia/Tokyo' });
        });
        it('rejects an unknown timezone, an empty name and an over-long name', async () => {
            await api().put('/me/profile').set(as('ann')).send({ fullName: 'Ann', timezone: 'Mars/Olympus' }).expect(422);
            await api().put('/me/profile').set(as('ann')).send({ fullName: '   ' }).expect(422);
            await api().put('/me/profile').set(as('ann')).send({ fullName: 'x'.repeat(151) }).expect(422);
        });
        it('saves the date format and rejects bad values or an empty body', async () => {
            const res = await api().put('/me/preferences').set(as('ann')).send({ dateFormat: 'ymd' }).expect(200);
            expect(res.body.user.dateFormat).toBe('ymd');
            await api().put('/me/preferences').set(as('ann')).send({ dateFormat: 'yyyy' }).expect(422);
            const num = await api().put('/me/preferences').set(as('ann')).send({ numberFormat: 'dot_comma' }).expect(200);
            expect(num.body.user).toMatchObject({ numberFormat: 'dot_comma', dateFormat: 'ymd' });
            await api().put('/me/preferences').set(as('ann')).send({ numberFormat: '1.234,5' }).expect(422);
            expect((await api().get('/me').set(as('ann')).expect(200)).body.user.theme).toBe('system');
            const dark = await api().put('/me/preferences').set(as('ann')).send({ theme: 'dark' }).expect(200);
            expect(dark.body.user).toMatchObject({ theme: 'dark', numberFormat: 'dot_comma' });
            await api().put('/me/preferences').set(as('ann')).send({ theme: 'sepia' }).expect(422);
            expect((await api().get('/me').set(as('bob')).expect(200)).body.user.theme).toBe('system');
            expect((await api().get('/me').set(as('bob')).expect(200)).body.user.numberFormat).toBe('comma_dot');
            await api().put('/me/preferences').set(as('ann')).send({}).expect(422);
        });
        it('keeps one account preferences away from another', async () => {
            const me = await api().get('/me').set(as('bob')).expect(200);
            expect(me.body.user).toMatchObject({ timezone: 'Asia/Phnom_Penh', dateFormat: 'dmy', language: 'en' });
        });
        it('does not move billing: the subscription period does not depend on the display timezone', async () => {
            const before = await prisma.subscription.findMany({ where: { userId: ids.ann }, select: { startsAt: true, expiresAt: true } });
            await api().put('/me/preferences').set(as('ann')).send({ timezone: 'Pacific/Auckland' }).expect(200);
            const after = await prisma.subscription.findMany({ where: { userId: ids.ann }, select: { startsAt: true, expiresAt: true } });
            expect(after).toEqual(before);
        });
    });
    describe('password', () => {
        it('rejects a wrong current password, a short one and the same password', async () => {
            await api().post('/me/password').set(as('ann')).send({ currentPassword: 'nope nope nope', newPassword: 'another long passphrase' }).expect(403);
            await api().post('/me/password').set(as('ann')).send({ currentPassword: PASSWORD, newPassword: 'short' }).expect(422);
            const same = await api().post('/me/password').set(as('ann')).send({ currentPassword: PASSWORD, newPassword: PASSWORD }).expect(422);
            expect(same.body.error?.code ?? same.body.code).toBe('password_reused');
        });
        it('changes the password, signs out other sessions, keeps this one and records the event', async () => {
            const other = await login(email('ann'));
            const next = 'a brand new passphrase';
            await api().post('/me/password').set(as('ann')).send({ currentPassword: PASSWORD, newPassword: next }).expect(204);
            await api().get('/me').set(as('ann')).expect(200);
            await api().get('/me').set({ Cookie: other.cookie }).expect(401);
            await api().post('/auth/login').send({ email: email('ann'), password: PASSWORD }).expect(401);
            await api().post('/auth/login').send({ email: email('ann'), password: next }).expect(200);
            const activity = await api().get('/me/security-activity').set(as('ann')).expect(200);
            expect(activity.body.items.map((e) => e.type)).toContain('password_changed');
            const stored = await prisma.user.findUniqueOrThrow({ where: { id: ids.ann }, select: { passwordHash: true } });
            expect(stored.passwordHash).not.toContain(next);
            expect(JSON.stringify(activity.body)).not.toContain(next);
        });
    });
    describe('email change', () => {
        it('starts empty, then shows the pending address after a request', async () => {
            expect((await api().get('/me/email-change').set(as('bob')).expect(200)).body.pending).toBeNull();
            await api().post('/me/email-change').set(as('bob')).send({ newEmail: email('bob-new'), password: 'wrong wrong wrong' }).expect(403);
            await api().post('/me/email-change').set(as('bob')).send({ newEmail: email('bob-new'), password: PASSWORD }).expect(202);
            const pending = (await api().get('/me/email-change').set(as('bob')).expect(200)).body.pending;
            expect(pending.newEmail).toBe(email('bob-new'));
            expect(new Date(pending.expiresAt).getTime()).toBeGreaterThan(Date.now());
            expect((await api().get('/me/email-change').set(as('ann')).expect(200)).body.pending).toBeNull();
        });
        it('never puts the token in an API response', async () => {
            const token = await inboxToken(email('bob-new'));
            const pending = await api().get('/me/email-change').set(as('bob')).expect(200);
            expect(JSON.stringify(pending.body)).not.toContain(token);
        });
        it('resend replaces the link: the old one stops working, the new one works', async () => {
            const oldToken = await inboxToken(email('bob-new'));
            await api().post('/me/email-change/resend').set(as('bob')).expect(202);
            const newToken = await inboxToken(email('bob-new'));
            expect(newToken).not.toBe(oldToken);
            await api().post('/auth/confirm-email-change').send({ token: oldToken }).expect(400);
            await api().post('/auth/confirm-email-change').send({ token: newToken }).expect(200);
            await api().post('/auth/confirm-email-change').send({ token: newToken }).expect(400);
            await api().get('/me').set(as('bob')).expect(401);
            const fresh = await login(email('bob-new'));
            cookies.bob = fresh.cookie;
            expect((await api().get('/me').set(as('bob')).expect(200)).body.user.email).toBe(email('bob-new'));
            const events = await prisma.securityEvent.findMany({ where: { userId: ids.bob } });
            expect(events.map((e) => e.type)).toEqual(expect.arrayContaining(['email_change_requested', 'email_changed']));
        });
        it('cancel removes the pending change and kills its link; resend then has nothing to send', async () => {
            await api().post('/me/email-change').set(as('ann')).send({ newEmail: email('ann-new'), password: 'a brand new passphrase' }).expect(202);
            const token = await inboxToken(email('ann-new'));
            await api().delete('/me/email-change').set(as('ann')).expect(204);
            expect((await api().get('/me/email-change').set(as('ann')).expect(200)).body.pending).toBeNull();
            await api().post('/auth/confirm-email-change').send({ token }).expect(400);
            await api().post('/me/email-change/resend').set(as('ann')).expect(404);
        });
        it('rejects an expired link', async () => {
            await api().post('/me/email-change').set(as('ann')).send({ newEmail: email('ann-new'), password: 'a brand new passphrase' }).expect(202);
            const token = await inboxToken(email('ann-new'));
            await prisma.emailToken.updateMany({ where: { userId: ids.ann, purpose: 'change_email', usedAt: null }, data: { expiresAt: new Date(Date.now() - 1000) } });
            expect((await api().get('/me/email-change').set(as('ann')).expect(200)).body.pending).toBeNull();
            await api().post('/auth/confirm-email-change').send({ token }).expect(400);
            await api().post('/auth/confirm-email-change').send({ token: 'not-a-real-token-value' }).expect(400);
        });
        it('does not use a pending change to another account email', async () => {
            await api().post('/me/email-change').set(as('ann')).send({ newEmail: email('gone'), password: 'a brand new passphrase' }).expect(202);
            expect((await api().get('/me/email-change').set(as('ann')).expect(200)).body.pending).toBeNull();
        });
    });
    describe('sessions', () => {
        it('lists only own sessions and marks the current one', async () => {
            const second = await login(email('gone'));
            const mine = await api().get('/me/sessions').set(as('gone')).expect(200);
            expect(mine.body.items.length).toBeGreaterThanOrEqual(2);
            expect(mine.body.items.filter((s) => s.current)).toHaveLength(1);
            const annSessions = await api().get('/me/sessions').set(as('ann')).expect(200);
            const goneIds = new Set(mine.body.items.map((s) => s.id));
            expect(annSessions.body.items.some((s) => goneIds.has(s.id))).toBe(false);
            expect(second.id).toBe(ids.gone);
        });
        it('cannot revoke another account session', async () => {
            const goneSession = (await api().get('/me/sessions').set(as('gone')).expect(200)).body.items[0];
            await api().delete(`/me/sessions/${goneSession.id}`).set(as('ann')).expect(404);
            await api().get('/me').set(as('gone')).expect(200);
        });
        it('revokes one other session', async () => {
            const extra = await login(email('gone'));
            const list = (await api().get('/me/sessions').set(as('gone')).expect(200)).body.items;
            const target = list.find((s) => !s.current);
            await api().delete(`/me/sessions/${target.id}`).set(as('gone')).expect(204);
            const after = (await api().get('/me/sessions').set(as('gone')).expect(200)).body.items;
            expect(after.some((s) => s.id === target.id)).toBe(false);
            expect(extra.cookie).toBeTruthy();
        });
        it('signs out all other sessions but keeps the current one', async () => {
            const a = await login(email('gone'));
            const b = await login(email('gone'));
            const res = await api().post('/me/sessions/revoke-others').set(as('gone')).expect(201);
            expect(res.body.revoked).toBeGreaterThanOrEqual(2);
            await api().get('/me').set(as('gone')).expect(200);
            await api().get('/me').set({ Cookie: a.cookie }).expect(401);
            await api().get('/me').set({ Cookie: b.cookie }).expect(401);
            const list = (await api().get('/me/sessions').set(as('gone')).expect(200)).body.items;
            expect(list).toHaveLength(1);
            expect(list[0].current).toBe(true);
        });
        it('does not list expired sessions', async () => {
            const stale = await login(email('gone'));
            await prisma.session.updateMany({ where: { userId: ids.gone, id: { not: (await api().get('/me/sessions').set(as('gone'))).body.items.find((s) => s.current).id } }, data: { expiresAt: new Date(Date.now() - 1000) } });
            const list = (await api().get('/me/sessions').set(as('gone')).expect(200)).body.items;
            expect(list).toHaveLength(1);
            await api().get('/me').set({ Cookie: stale.cookie }).expect(401);
        });
    });
    describe('security activity', () => {
        it('shows only real events for the signed-in user, newest first', async () => {
            const bad = await api().post('/auth/login').send({ email: email('gone'), password: 'wrong wrong wrong' });
            expect(bad.status).toBe(401);
            const res = await api().get('/me/security-activity').set(as('gone')).expect(200);
            const types = res.body.items.map((e) => e.type);
            expect(types).toEqual(expect.arrayContaining(['login', 'login_failed', 'other_sessions_revoked', 'session_revoked']));
            const times = res.body.items.map((e) => new Date(e.createdAt).getTime());
            expect([...times].sort((x, y) => y - x)).toEqual(times);
            const other = await api().get('/me/security-activity').set(as('bob')).expect(200);
            expect(other.body.items.map((e) => e.type)).not.toContain('login_failed');
        });
    });
    describe('notification preferences', () => {
        it('defaults every optional group to on', async () => {
            const res = await api().get('/me/notifications/preferences').set(as('bob')).expect(200);
            const values = Object.values(res.body.preferences);
            expect(values.length).toBeGreaterThan(5);
            expect(values.every((v) => v === true)).toBe(true);
        });
        it('rejects unknown groups and non-boolean values', async () => {
            const current = (await api().get('/me/notifications/preferences').set(as('bob')).expect(200)).body.preferences;
            await api().put('/me/notifications/preferences').set(as('bob')).send({ ...current, security_alerts: false }).expect(422);
            await api().put('/me/notifications/preferences').set(as('bob')).send({ ...current, run_done: 'no' }).expect(422);
            const { run_done: _omitted, ...partial } = current;
            await api().put('/me/notifications/preferences').set(as('bob')).send(partial).expect(422);
        });
        it('persists a switched-off group and skips those notifications, but not other groups or mandatory ones', async () => {
            const current = (await api().get('/me/notifications/preferences').set(as('bob')).expect(200)).body.preferences;
            const saved = await api().put('/me/notifications/preferences').set(as('bob')).send({ ...current, run_done: false, sub_requests: false }).expect(200);
            expect(saved.body.preferences).toMatchObject({ run_done: false, sub_requests: false, run_failed: true });
            const reread = await api().get('/me/notifications/preferences').set(as('bob')).expect(200);
            expect(reread.body.preferences.run_done).toBe(false);
            await notifications.create(ids.bob, 'run_done', { name: 'x' }, { dedupeKey: 'it-1' });
            await notifications.create(ids.bob, 'sub_request_approved', {}, { dedupeKey: 'it-2' });
            await notifications.create(ids.bob, 'run_failed', { name: 'x' }, { dedupeKey: 'it-3' });
            await notifications.create(ids.bob, 'sub_suspended', {}, { dedupeKey: 'it-4' });
            await notifications.create(ids.bob, 'run_failed', { name: 'x' }, { dedupeKey: 'it-3' });
            const types = (await prisma.notification.findMany({ where: { userId: ids.bob } })).map((n) => n.type).sort();
            expect(types).toEqual(['run_failed', 'sub_suspended']);
        });
        it('does not change another account preferences', async () => {
            const res = await api().get('/me/notifications/preferences').set(as('gone')).expect(200);
            expect(res.body.preferences.run_done).toBe(true);
        });
        it('delivers again after the group is switched back on', async () => {
            const current = (await api().get('/me/notifications/preferences').set(as('bob')).expect(200)).body.preferences;
            await api().put('/me/notifications/preferences').set(as('bob')).send({ ...current, run_done: true }).expect(200);
            await notifications.create(ids.bob, 'run_done', { name: 'y' }, { dedupeKey: 'it-5' });
            const types = (await prisma.notification.findMany({ where: { userId: ids.bob } })).map((n) => n.type);
            expect(types).toContain('run_done');
        });
    });
    describe('export', () => {
        it('contains only the signed-in account, with safe headers and no credentials', async () => {
            await api().put('/me/preferences').set(as('gone')).send({ dateFormat: 'mdy' }).expect(200);
            const res = await api().get('/me/export').set(as('gone')).expect(200);
            expect(res.headers['content-disposition']).toContain('attachment');
            expect(res.headers['cache-control']).toBe('no-store');
            expect(res.headers['x-content-type-options']).toBe('nosniff');
            expect(res.body.profile.email).toBe(email('gone'));
            expect(res.body.preferences.dateFormat).toBe('mdy');
            const text = JSON.stringify(res.body);
            expect(text).not.toContain(email('ann'));
            expect(text).not.toContain(email('bob-new'));
            expect(text.toLowerCase()).not.toContain('passwordhash');
            expect(text.toLowerCase()).not.toContain('tokenhash');
            expect(text).not.toContain('scrypt$');
        });
    });
    describe('delete account', () => {
        it('needs the typed confirmation, the right password, and leaves other accounts alone', async () => {
            await api().post('/me/delete').set(as('gone')).send({ password: PASSWORD }).expect(422);
            await api().post('/me/delete').set(as('gone')).send({ password: PASSWORD, confirm: 'delete' }).expect(422);
            await api().post('/me/delete').set(as('gone')).send({ password: 'wrong wrong wrong', confirm: 'DELETE' }).expect(403);
            expect(await prisma.user.count({ where: { id: ids.gone } })).toBe(1);
        });
        it('soft deletes: closes the account and signs it out, keeps the rows, and touches nobody else', async () => {
            await api().post('/me/delete').set(as('gone')).send({ password: PASSWORD, confirm: 'DELETE' }).expect(204);
            const row = await prisma.user.findUniqueOrThrow({ where: { id: ids.gone } });
            expect(row.deletedAt).not.toBeNull();
            expect(row.isActive).toBe(false);
            expect(await prisma.userPreference.count({ where: { userId: ids.gone } })).toBe(1);
            expect(await prisma.securityEvent.count({ where: { userId: ids.gone } })).toBeGreaterThan(0);
            expect(await prisma.session.count({ where: { userId: ids.gone, revokedAt: null } })).toBe(0);
            await api().get('/me').set(as('gone')).expect(401);
            await api().post('/auth/login').send({ email: email('gone'), password: PASSWORD }).expect(401);
            await api().get('/me').set(as('ann')).expect(200);
            expect(await prisma.user.count({ where: { id: { in: [ids.ann, ids.bob] }, deletedAt: null } })).toBe(2);
        });
    });
});
//# sourceMappingURL=settings.int-spec.js.map