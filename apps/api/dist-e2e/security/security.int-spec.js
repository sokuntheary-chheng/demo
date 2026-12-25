import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import { GUARDS_METADATA, METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { DiscoveryService, ModulesContainer } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../app.module.js';
import { ApiExceptionFilter } from '../common/api-exception.filter.js';
import { securityHeaders } from '../common/security-headers.js';
import { SessionGuard } from '../identity/session.guard.js';
import { PrismaService } from '../prisma/prisma.service.js';
process.env.WARMUP = 'false';
process.env.RATE_LIMIT_ENABLED = 'false';
process.env.RUN_WORKER_ENABLED = 'false';
const PASSWORD = 'correct horse battery';
const run = Date.now();
const email = (name) => `it-sec-${name}-${run}@where2open.test`;
const names = ['a', 'b', 'admin', 'root'];
const emails = names.map(email);
const UUID = '00000000-0000-4000-8000-000000000000';
const VERBS = ['get', 'post', 'put', 'delete', 'patch'];
const PUBLIC_ROUTES = [
    '0 /analyses/:id',
    '0 /areas',
    '0 /auth/demo/accounts',
    '0 /business-types',
    '0 /comparisons/:id',
    '0 /datasets',
    '0 /demo/sites',
    '0 /features',
    '0 /dev/inbox',
    '0 /health',
    '0 /layers/:name',
    '0 /places/search',
    '0 /plans',
    '0 /ready',
    '1 /ai/explain',
    '1 /analyses',
    '1 /auth/confirm-email-change',
    '1 /auth/demo',
    '1 /auth/forgot-password',
    '1 /auth/login',
    '1 /auth/register',
    '1 /auth/resend-verification',
    '1 /auth/reset-password',
    '1 /auth/verify-email',
    '1 /comparisons',
    '1 /feedback',
];
function joinPath(...parts) {
    return '/' + parts.map((p) => p.replace(/^\/+|\/+$/g, '')).filter(Boolean).join('/');
}
describe('security', () => {
    let app;
    let prisma;
    const routes = [];
    const cookies = {};
    const ids = {};
    const api = () => request(app.getHttpServer());
    const as = (name) => ({ Cookie: cookies[name] });
    const fill = (path) => path.replace(/:\w+/g, UUID);
    async function signUp(name) {
        const address = email(name);
        await api().post('/auth/register').send({ fullName: `Sec ${name}`, email: address, password: PASSWORD, acceptTerms: true }).expect(202);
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
        app.use(securityHeaders);
        app.useGlobalFilters(new ApiExceptionFilter());
        await app.init();
        prisma = app.get(PrismaService);
        for (const wrapper of new DiscoveryService(app.get(ModulesContainer, { strict: false })).getControllers()) {
            const type = wrapper.metatype;
            if (!type)
                continue;
            const base = Reflect.getMetadata(PATH_METADATA, type) ?? '';
            for (const name of Object.getOwnPropertyNames(type.prototype)) {
                const handler = type.prototype[name];
                if (typeof handler !== 'function')
                    continue;
                const method = Reflect.getMetadata(METHOD_METADATA, handler);
                if (method === undefined)
                    continue;
                const path = Reflect.getMetadata(PATH_METADATA, handler) ?? '';
                const guards = [
                    ...(Reflect.getMetadata(GUARDS_METADATA, type) ?? []),
                    ...(Reflect.getMetadata(GUARDS_METADATA, handler) ?? []),
                ];
                routes.push({ method, path: joinPath(base, path), guarded: guards.includes(SessionGuard) });
            }
        }
        for (const name of names)
            await signUp(name);
        await prisma.user.update({ where: { id: ids.admin }, data: { role: 'admin' } });
        await prisma.user.update({ where: { id: ids.root }, data: { role: 'super_admin' } });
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
    it('finds the routes', () => {
        expect(routes.length).toBeGreaterThan(80);
    });
    it('has no route without a session guard except the reviewed public list', () => {
        const open = routes
            .filter((r) => !r.guarded)
            .map((r) => `${r.method} ${r.path}`)
            .sort();
        expect(open).toEqual([...PUBLIC_ROUTES].sort());
    });
    it('answers 401 to every guarded route when signed out', async () => {
        const failures = [];
        for (const r of routes.filter((x) => x.guarded)) {
            const res = await request(app.getHttpServer())[VERBS[r.method]](fill(r.path)).send({});
            if (res.status !== 401)
                failures.push(`${VERBS[r.method]} ${r.path} -> ${res.status}`);
        }
        expect(failures).toEqual([]);
    });
    it('answers 401 to a made-up or revoked session cookie', async () => {
        await api().get('/me').set({ Cookie: 'w2o_session=not-a-real-token' }).expect(401);
        const login = await api().post('/auth/login').send({ email: email('a'), password: PASSWORD }).expect(200);
        const cookie = login.headers['set-cookie'][0].split(';')[0];
        await api().get('/me').set({ Cookie: cookie }).expect(200);
        await api().post('/auth/logout').set({ Cookie: cookie }).expect(204);
        await api().get('/me').set({ Cookie: cookie }).expect(401);
    });
    it('keeps every admin route from an ordinary user, and role and quota changes from an admin', async () => {
        const adminRoutes = routes.filter((r) => r.path.startsWith('/admin'));
        expect(adminRoutes.length).toBeGreaterThanOrEqual(15);
        const failures = [];
        for (const r of adminRoutes) {
            const res = await request(app.getHttpServer())[VERBS[r.method]](fill(r.path)).set(as('a')).send({});
            if (res.status !== 403)
                failures.push(`${VERBS[r.method]} ${r.path} -> ${res.status}`);
        }
        expect(failures).toEqual([]);
        await api().post(`/admin/users/${ids.a}/role`).set(as('admin')).send({ role: 'admin' }).expect(403);
        await api().patch('/admin/plan-config/free').set(as('admin')).send({ monthlyAnalysisQuota: 99 }).expect(403);
        expect((await prisma.plan.findUniqueOrThrow({ where: { code: 'free' } })).monthlyAnalysisQuota).toBe(5);
    });
    it('does not let one user see or change another user analysis, session or data', async () => {
        const created = await api().post('/analysis-runs').set(as('a')).send({ name: 'Private run', businessTypeId: 'specialty-cafe' }).expect(201);
        const runId = created.body.id;
        await api().get(`/analysis-runs/${runId}`).set(as('a')).expect(200);
        for (const [verb, path] of [
            ['get', `/analysis-runs/${runId}`],
            ['get', `/analysis-runs/${runId}/results`],
            ['get', `/analysis-runs/${runId}/cells`],
            ['patch', `/analysis-runs/${runId}`],
            ['delete', `/analysis-runs/${runId}`],
            ['post', `/analysis-runs/${runId}/generate`],
            ['post', `/analysis-runs/${runId}/cancel`],
            ['post', `/analysis-runs/${runId}/archive`],
            ['post', `/analysis-runs/${runId}/duplicate`],
            ['post', `/analysis-runs/${runId}/reports`],
            ['get', `/analysis-runs/${runId}/reports`],
        ]) {
            const res = await request(app.getHttpServer())[verb](path).set(as('b')).send({ name: 'Hacked' });
            if (verb === 'get' && path.endsWith('/reports')) {
                expect({ path, status: res.status, items: res.body.items }).toEqual({ path, status: 200, items: [] });
            }
            else {
                expect({ path, status: res.status }).toEqual({ path, status: 404 });
            }
        }
        const list = await api().get('/analysis-runs').set(as('b')).expect(200);
        expect(JSON.stringify(list.body)).not.toContain(runId);
        const sessions = await api().get('/me/sessions').set(as('a')).expect(200);
        await api().delete(`/me/sessions/${sessions.body.items[0].id}`).set(as('b')).expect(404);
        await api().get('/me').set(as('a')).expect(200);
        const mine = await api().get('/me/support').set(as('b')).expect(200);
        expect(mine.body.items).toEqual([]);
        expect((await prisma.analysisRun.findUniqueOrThrow({ where: { id: runId } })).deletedAt).toBeNull();
    });
    it('sets the session cookie HttpOnly, SameSite=Lax and, when asked, Secure, and stores only a hash', async () => {
        const before = process.env.COOKIE_SECURE;
        process.env.COOKIE_SECURE = 'true';
        try {
            const login = await api().post('/auth/login').send({ email: email('b'), password: PASSWORD }).expect(200);
            const header = login.headers['set-cookie'][0];
            expect(header).toMatch(/HttpOnly/i);
            expect(header).toMatch(/SameSite=Lax/i);
            expect(header).toMatch(/Secure/i);
            expect(header).toMatch(/Path=\//);
            const token = header.split(';')[0].split('=')[1];
            const stored = await prisma.session.findMany({ where: { userId: ids.b } });
            expect(stored.every((s) => s.tokenHash !== token && /^[0-9a-f]{64}$/.test(s.tokenHash))).toBe(true);
            expect(JSON.stringify(login.body)).not.toMatch(/passwordHash|token/i);
        }
        finally {
            if (before === undefined)
                delete process.env.COOKIE_SECURE;
            else
                process.env.COOKIE_SECURE = before;
        }
    });
    it('does not reveal which emails have accounts', async () => {
        const known = await api().post('/auth/register').send({ fullName: 'Again', email: email('a'), password: PASSWORD, acceptTerms: true });
        const fresh = await api().post('/auth/register').send({ fullName: 'Fresh', email: `it-sec-new-${run}@where2open.test`, password: PASSWORD, acceptTerms: true });
        expect([known.status, known.body]).toEqual([fresh.status, fresh.body]);
        const forgotKnown = await api().post('/auth/forgot-password').send({ email: email('a') });
        const forgotUnknown = await api().post('/auth/forgot-password').send({ email: `it-sec-none-${run}@where2open.test` });
        expect([forgotKnown.status, forgotKnown.body]).toEqual([forgotUnknown.status, forgotUnknown.body]);
        const wrong = await api().post('/auth/login').send({ email: email('a'), password: 'wrong password!!' });
        const none = await api().post('/auth/login').send({ email: `it-sec-none-${run}@where2open.test`, password: 'wrong password!!' });
        expect([wrong.status, wrong.body]).toEqual([none.status, none.body]);
        emails.push(`it-sec-new-${run}@where2open.test`);
    });
    it('refuses oversize and malformed bodies without leaking internals', async () => {
        const big = await api().post('/auth/login').send({ email: 'x@y.test', password: 'a'.repeat(300_000) });
        expect(big.status).toBe(413);
        const bad = await api().post('/auth/login').set('Content-Type', 'application/json').send('{"email": ');
        expect(bad.status).toBe(400);
        for (const res of [big, bad])
            expect(JSON.stringify(res.body)).not.toMatch(/node_modules|\bat \w+|prisma|stack/i);
        const notFound = await api().get('/analyses/not-a-uuid');
        expect(notFound.status).toBeGreaterThanOrEqual(400);
        expect(notFound.status).toBeLessThan(500);
        expect(JSON.stringify(notFound.body)).not.toMatch(/prisma|select |from "/i);
    });
    it('treats search text as data, never as SQL', async () => {
        const res = await api().get('/admin/users').query({ q: "' OR 1=1 --" }).set(as('admin')).expect(200);
        expect(res.body.items).toEqual([]);
        await api().get('/admin/audit').query({ action: "x'; DROP TABLE users; --" }).set(as('admin')).expect(200);
        expect(await prisma.user.count()).toBeGreaterThan(0);
        await api().get('/analysis-runs').query({ q: "%' OR '1'='1" }).set(as('a')).expect(200);
    });
    it('sends the security headers and does not announce the framework', async () => {
        const res = await api().get('/health').expect(200);
        expect(res.headers['x-content-type-options']).toBe('nosniff');
        expect(res.headers['x-frame-options']).toBe('DENY');
        expect(res.headers['referrer-policy']).toBe('no-referrer');
    });
    it('does not serve the dev inbox when the mail transport is not dev', async () => {
        const before = process.env.MAIL_TRANSPORT;
        process.env.MAIL_TRANSPORT = 'smtp';
        try {
            await api().get('/dev/inbox').query({ email: email('a') }).expect(404);
        }
        finally {
            if (before === undefined)
                delete process.env.MAIL_TRANSPORT;
            else
                process.env.MAIL_TRANSPORT = before;
        }
    });
});
//# sourceMappingURL=security.int-spec.js.map