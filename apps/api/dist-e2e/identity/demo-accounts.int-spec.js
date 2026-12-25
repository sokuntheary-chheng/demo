import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../app.module.js';
import { ApiExceptionFilter } from '../common/api-exception.filter.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ensureDemoAccount } from './demo-accounts.js';
process.env.WARMUP = 'false';
process.env.RATE_LIMIT_ENABLED = 'false';
process.env.RUN_WORKER_ENABLED = 'false';
process.env.EMAIL_DELIVERY = 'disabled';
const run = Date.now();
const email = (name) => `it-demo-${name}-${run}@where2open.test`;
const emails = ['free', 'pro', 'admin'].map(email);
const PASSWORD = 'a demo password 1';
describe('pilot without email: demo accounts and the disabled flag', () => {
    let app;
    let prisma;
    const api = () => request(app.getHttpServer());
    beforeAll(async () => {
        const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
        app = moduleRef.createNestApplication();
        app.useGlobalFilters(new ApiExceptionFilter());
        await app.init();
        prisma = app.get(PrismaService);
    }, 120_000);
    afterAll(async () => {
        const ids = (await prisma.user.findMany({ where: { email: { in: emails } }, select: { id: true } })).map((u) => u.id);
        await prisma.subscriptionEvent.deleteMany({ where: { userId: { in: ids } } });
        await prisma.user.deleteMany({ where: { email: { in: emails } } });
        await app.close();
    });
    it('reports that email is disabled and refuses every flow that needs an email link, with one clear message', async () => {
        expect((await api().get('/features').expect(200)).body).toEqual({ emailDelivery: 'disabled', demo: false });
        const signup = await api().post('/auth/register').send({ fullName: 'New Person', email: email('new'), password: PASSWORD, acceptTerms: true }).expect(503);
        expect(signup.body.error).toMatchObject({ code: 'email_disabled', message: expect.stringMatching(/demo accounts/i) });
        await api().post('/auth/forgot-password').send({ email: email('free') }).expect(503);
        await api().post('/auth/resend-verification').send({ email: email('free') }).expect(503);
        expect(await prisma.user.count({ where: { email: email('new') } })).toBe(0);
    });
    it('creates confirmed accounts that can sign in: a free user, a plan subscriber and an admin', async () => {
        expect(await ensureDemoAccount(prisma, { email: email('free'), fullName: 'Demo Free', password: PASSWORD, role: 'user', planCode: 'free' })).toBe('created');
        expect(await ensureDemoAccount(prisma, { email: email('pro'), fullName: 'Demo Pro', password: PASSWORD, role: 'user', planCode: 'business', planDays: 30 })).toBe('created');
        expect(await ensureDemoAccount(prisma, { email: email('admin'), fullName: 'Demo Admin', password: PASSWORD, role: 'admin', planCode: 'free' })).toBe('created');
        const free = await api().post('/auth/login').send({ email: email('free'), password: PASSWORD }).expect(200);
        expect(free.body.user).toMatchObject({ role: 'user', emailVerified: true, onboarded: true });
        const proLogin = await api().post('/auth/login').send({ email: email('pro'), password: PASSWORD }).expect(200);
        const sub = await api().get('/me/subscription').set('Cookie', proLogin.headers['set-cookie'][0].split(';')[0]).expect(200);
        expect(sub.body.plan.code).toBe('business');
        expect(sub.body.usage.quota).toBe(100);
        const days = (new Date(sub.body.expiresAt).getTime() - Date.now()) / 86_400_000;
        expect(days).toBeGreaterThan(29);
        expect(days).toBeLessThanOrEqual(30);
        const admin = await api().post('/auth/login').send({ email: email('admin'), password: PASSWORD }).expect(200);
        expect(admin.body.user.role).toBe('admin');
    });
    it('can be run again safely: an existing account keeps its password unless a reset is asked for, and the password is never stored in plain', async () => {
        const before = (await prisma.user.findUniqueOrThrow({ where: { email: email('free') } })).passwordHash;
        expect(await ensureDemoAccount(prisma, { email: email('free'), fullName: 'Demo Free', password: 'another password 22', role: 'user', planCode: 'free' })).toBe('unchanged');
        expect((await prisma.user.findUniqueOrThrow({ where: { email: email('free') } })).passwordHash).toBe(before);
        await api().post('/auth/login').send({ email: email('free'), password: 'another password 22' }).expect(401);
        expect(await ensureDemoAccount(prisma, { email: email('free'), fullName: 'Demo Free', password: 'another password 22', role: 'user', planCode: 'free' }, { resetPassword: true })).toBe('password_reset');
        await api().post('/auth/login').send({ email: email('free'), password: 'another password 22' }).expect(200);
        const row = await prisma.user.findUniqueOrThrow({ where: { email: email('free') } });
        expect(row.passwordHash).not.toContain('another password 22');
        expect(await prisma.subscription.count({ where: { userId: row.id, status: 'active' } })).toBe(1);
    });
});
//# sourceMappingURL=demo-accounts.int-spec.js.map