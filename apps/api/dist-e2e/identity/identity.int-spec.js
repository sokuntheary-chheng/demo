import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../app.module.js';
import { ApiExceptionFilter } from '../common/api-exception.filter.js';
import { PrismaService } from '../prisma/prisma.service.js';
process.env.WARMUP = 'false';
process.env.RATE_LIMIT_ENABLED = 'false';
const PASSWORD = 'correct horse battery';
const run = Date.now();
const emailA = `it-a-${run}@where2open.test`;
const emailB = `it-b-${run}@where2open.test`;
describe('identity', () => {
    let app;
    let prisma;
    const api = () => request(app.getHttpServer());
    const cookieOf = (res) => res.headers['set-cookie'][0].split(';')[0];
    async function linkFor(email) {
        const res = await api().get('/dev/inbox').query({ email }).expect(200);
        return res.body.items[0].link;
    }
    const tokenOf = (link) => new URL(link).searchParams.get('token');
    async function registerAndVerify(email) {
        await api()
            .post('/auth/register')
            .send({ fullName: 'Test User', email, password: PASSWORD, acceptTerms: true })
            .expect(202);
        await api()
            .post('/auth/verify-email')
            .send({ token: tokenOf(await linkFor(email)) })
            .expect(200);
    }
    beforeAll(async () => {
        const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
        app = moduleRef.createNestApplication();
        app.useGlobalFilters(new ApiExceptionFilter());
        await app.init();
        prisma = app.get(PrismaService);
    }, 60_000);
    afterAll(async () => {
        await prisma.user.deleteMany({ where: { email: { in: [emailA, emailB] } } });
        await prisma.devMail.deleteMany({ where: { toEmail: { in: [emailA, emailB] } } });
        await app.close();
    });
    it('refuses sign-in before the email is verified, then allows it after', async () => {
        await api()
            .post('/auth/register')
            .send({ fullName: 'Test User', email: emailA, password: PASSWORD, acceptTerms: true })
            .expect(202);
        const early = await api().post('/auth/login').send({ email: emailA, password: PASSWORD }).expect(403);
        expect(early.body.error.code).toBe('email_not_verified');
        await api()
            .post('/auth/verify-email')
            .send({ token: tokenOf(await linkFor(emailA)) })
            .expect(200);
        const login = await api().post('/auth/login').send({ email: emailA, password: PASSWORD }).expect(200);
        expect(login.body.user).toMatchObject({ email: emailA, role: 'user', emailVerified: true, onboarded: false });
        expect(login.headers['set-cookie'][0]).toMatch(/HttpOnly/);
    });
    it('does not reveal whether an email has an account', async () => {
        const known = await api().post('/auth/forgot-password').send({ email: emailA }).expect(202);
        const unknown = await api()
            .post('/auth/forgot-password')
            .send({ email: `nobody-${run}@where2open.test` })
            .expect(202);
        expect(known.body).toEqual(unknown.body);
        const wrong = await api().post('/auth/login').send({ email: emailA, password: 'not the password' }).expect(401);
        const none = await api()
            .post('/auth/login')
            .send({ email: `nobody-${run}@where2open.test`, password: 'x' })
            .expect(401);
        expect(wrong.body.error.code).toBe(none.body.error.code);
    });
    it('requires a session for /me and ends it on logout', async () => {
        await api().get('/me').expect(401);
        const login = await api().post('/auth/login').send({ email: emailA, password: PASSWORD }).expect(200);
        const cookie = cookieOf(login);
        const me = await api().get('/me').set('Cookie', cookie).expect(200);
        expect(me.body.user.email).toBe(emailA);
        await api().post('/auth/logout').set('Cookie', cookie).expect(204);
        await api().get('/me').set('Cookie', cookie).expect(401);
    });
    it('resets a password once and revokes the old sessions', async () => {
        const login = await api().post('/auth/login').send({ email: emailA, password: PASSWORD }).expect(200);
        const cookie = cookieOf(login);
        await api().post('/auth/forgot-password').send({ email: emailA }).expect(202);
        const token = tokenOf(await linkFor(emailA));
        const next = 'a brand new password';
        await api().post('/auth/reset-password').send({ token, password: next }).expect(200);
        await api().post('/auth/reset-password').send({ token, password: 'another password!' }).expect(400);
        await api().get('/me').set('Cookie', cookie).expect(401);
        await api().post('/auth/login').send({ email: emailA, password: PASSWORD }).expect(401);
        await api().post('/auth/login').send({ email: emailA, password: next }).expect(200);
    });
    it("keeps one account from seeing or revoking another account's sessions", async () => {
        await registerAndVerify(emailB);
        const a = cookieOf(await api().post('/auth/login').send({ email: emailA, password: 'a brand new password' }).expect(200));
        const b = cookieOf(await api().post('/auth/login').send({ email: emailB, password: PASSWORD }).expect(200));
        const listA = await api().get('/me/sessions').set('Cookie', a).expect(200);
        const listB = await api().get('/me/sessions').set('Cookie', b).expect(200);
        const idsA = listA.body.items.map((s) => s.id);
        expect(listB.body.items.some((s) => idsA.includes(s.id))).toBe(false);
        await api().delete(`/me/sessions/${idsA[0]}`).set('Cookie', b).expect(404);
        await api().get('/me').set('Cookie', a).expect(200);
    });
    it('locks the account after repeated failures', async () => {
        for (let i = 0; i < 5; i++) {
            await api().post('/auth/login').send({ email: emailB, password: 'wrong password!' }).expect(401);
        }
        const locked = await api().post('/auth/login').send({ email: emailB, password: PASSWORD }).expect(429);
        expect(locked.body.error.code).toBe('account_locked');
    });
    it('records onboarding and the chosen language', async () => {
        const cookie = cookieOf(await api().post('/auth/login').send({ email: emailA, password: 'a brand new password' }).expect(200));
        const res = await api()
            .post('/me/onboarding')
            .set('Cookie', cookie)
            .send({ language: 'km', businessInterests: ['specialty-cafe'] })
            .expect(200);
        expect(res.body.user).toMatchObject({ onboarded: true, language: 'km' });
    });
});
//# sourceMappingURL=identity.int-spec.js.map