var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DATE_FORMATS, DEFAULT_TIMEZONE, NUMBER_FORMATS, THEMES, } from '@where2open/contracts';
import { ApiError } from '../common/api-error.js';
import { positiveInt } from '../common/env.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { Mailer } from './mailer.js';
import { burnPasswordCheck, hashPassword, verifyPassword } from './password.js';
import { assertNotDemo } from './demo-lock.js';
import { DemoPoolService } from './demo-pool.service.js';
import { hashToken, issueToken } from './tokens.js';
const DAY_MS = 24 * 60 * 60 * 1000;
const VERIFY_TTL_MS = DAY_MS;
const RESET_TTL_MS = 60 * 60 * 1000;
const SESSION_TTL_MS = 30 * DAY_MS;
const TOUCH_AFTER_MS = 5 * 60 * 1000;
const MAX_FAILED_LOGINS = 5;
const LOCK_MS = 15 * 60 * 1000;
function toSessionUser(row) {
    return {
        id: row.id,
        email: row.email,
        fullName: row.fullName,
        role: row.role,
        emailVerified: row.emailVerifiedAt !== null,
        onboarded: row.onboardedAt !== null,
        isDemo: row.isDemo,
        language: row.preferences?.language === 'km' ? 'km' : 'en',
        timezone: row.preferences?.timezone ?? DEFAULT_TIMEZONE,
        dateFormat: DATE_FORMATS.includes(row.preferences?.dateFormat ?? '')
            ? row.preferences?.dateFormat
            : 'dmy',
        numberFormat: NUMBER_FORMATS.includes(row.preferences?.numberFormat ?? '')
            ? row.preferences?.numberFormat
            : 'comma_dot',
        theme: THEMES.includes(row.preferences?.theme ?? '')
            ? row.preferences?.theme
            : 'system',
    };
}
const SECURITY_EVENT_RETENTION_MS = 180 * DAY_MS;
let IdentityService = class IdentityService {
    prisma;
    mailer;
    demo;
    webBase;
    sessionTtlMs;
    emailDisabled;
    constructor(prisma, mailer, demo, config) {
        this.prisma = prisma;
        this.mailer = mailer;
        this.demo = demo;
        this.webBase = (config.get('WEB_BASE_URL') ?? 'http://localhost:3000').replace(/\/+$/, '');
        this.emailDisabled = config.get('EMAIL_DELIVERY') === 'disabled';
        this.sessionTtlMs = positiveInt(config.get('SESSION_TTL_DAYS'), 30) * DAY_MS || SESSION_TTL_MS;
    }
    emailDelivery() {
        return this.emailDisabled ? 'disabled' : 'enabled';
    }
    demoEnabled() {
        return this.demo.enabled();
    }
    async demoAccounts() {
        if (!this.demo.enabled())
            throw new ApiError(404, 'not_found', 'Not found.');
        return this.demo.available();
    }
    async demoLeave(auth, reason) {
        if (auth.user.isDemo)
            await this.demo.leave(auth.sessionId, reason);
    }
    async demoStay(auth) {
        if (auth.user.isDemo)
            await this.demo.stay(auth.sessionId);
    }
    async demoLogin(client, account) {
        if (!this.demo.enabled())
            throw new ApiError(404, 'not_found', 'Not found.');
        const claimed = await this.demo.claim(client, account);
        const user = await this.prisma.user.findUniqueOrThrow({ where: { id: claimed.userId }, include: { preferences: true } });
        return { token: claimed.token, ttlMs: claimed.ttlMs, user: toSessionUser(user) };
    }
    requireEmail() {
        if (this.emailDisabled) {
            throw new ApiError(503, 'email_disabled', 'Email confirmation is disabled in this pilot. Use the demo accounts.');
        }
    }
    async register(input) {
        this.requireEmail();
        const existing = await this.prisma.user.findUnique({ where: { email: input.email }, select: { id: true } });
        if (existing) {
            await this.mailer.send({
                to: input.email,
                subject: 'Where2Open: you already have an account',
                body: 'Someone tried to register with this email. If it was you, sign in or reset your password.',
                link: `${this.webBase}/login`,
            });
            return;
        }
        const passwordHash = await hashPassword(input.password);
        const user = await this.prisma.user.create({
            data: {
                email: input.email,
                fullName: input.fullName,
                passwordHash,
                subscriptions: { create: { plan: { connect: { code: 'free' } } } },
            },
            select: { id: true },
        });
        await this.sendVerification(user.id, input.email);
    }
    async resendVerification(email) {
        this.requireEmail();
        const user = await this.prisma.user.findUnique({
            where: { email },
            select: { id: true, emailVerifiedAt: true, deletedAt: true },
        });
        if (user && !user.deletedAt && !user.emailVerifiedAt)
            await this.sendVerification(user.id, email);
    }
    async verifyEmail(token) {
        const row = await this.takeToken(token, 'verify_email');
        await this.prisma.user.update({ where: { id: row.userId }, data: { emailVerifiedAt: new Date() } });
    }
    async login(email, password, client) {
        const user = await this.prisma.user.findUnique({ where: { email }, include: { preferences: true } });
        if (!user?.passwordHash || !user.isActive || user.isDemo) {
            await burnPasswordCheck(password);
            throw invalidCredentials();
        }
        if (user.lockedUntil && user.lockedUntil > new Date()) {
            throw new ApiError(429, 'account_locked', 'Too many failed sign-ins. Try again in a few minutes.');
        }
        if (!(await verifyPassword(password, user.passwordHash))) {
            const failed = user.failedLogins + 1;
            await this.prisma.user.update({
                where: { id: user.id },
                data: failed >= MAX_FAILED_LOGINS
                    ? { failedLogins: 0, lockedUntil: new Date(Date.now() + LOCK_MS) }
                    : { failedLogins: failed },
            });
            await this.recordSecurityEvent(user.id, 'login_failed', client.ip);
            throw invalidCredentials();
        }
        if (!user.emailVerifiedAt) {
            throw new ApiError(403, 'email_not_verified', 'Verify your email before signing in.');
        }
        if (user.failedLogins > 0 || user.lockedUntil) {
            await this.prisma.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null } });
        }
        const { token, hash } = issueToken();
        await this.prisma.session.create({
            data: {
                userId: user.id,
                tokenHash: hash,
                ip: client.ip?.slice(0, 64) ?? null,
                userAgent: client.userAgent?.slice(0, 300) ?? null,
                expiresAt: new Date(Date.now() + this.sessionTtlMs),
            },
        });
        await this.recordSecurityEvent(user.id, 'login', client.ip);
        return { token, user: toSessionUser(user) };
    }
    async recordSecurityEvent(userId, type, ip) {
        await this.prisma.securityEvent.create({ data: { userId, type, ip: ip?.slice(0, 64) ?? null } });
        await this.prisma.securityEvent.deleteMany({
            where: { userId, createdAt: { lt: new Date(Date.now() - SECURITY_EVENT_RETENTION_MS) } },
        });
    }
    async securityActivity(auth) {
        const rows = await this.prisma.securityEvent.findMany({
            where: { userId: auth.user.id },
            orderBy: { createdAt: 'desc' },
            take: 20,
        });
        return rows.map((r) => ({
            id: r.id,
            type: r.type,
            ip: r.ip,
            createdAt: r.createdAt.toISOString(),
        }));
    }
    async authenticate(token) {
        const session = await this.prisma.session.findUnique({
            where: { tokenHash: hashToken(token) },
            include: { user: { include: { preferences: true } } },
        });
        const now = new Date();
        if (!session || session.revokedAt || session.expiresAt <= now || !session.user.isActive)
            return null;
        if (now.getTime() - session.lastSeenAt.getTime() > TOUCH_AFTER_MS) {
            await this.prisma.session.update({ where: { id: session.id }, data: { lastSeenAt: now } });
        }
        return { user: toSessionUser(session.user), sessionId: session.id };
    }
    async logout(sessionId) {
        await this.prisma.session.updateMany({
            where: { id: sessionId, revokedAt: null },
            data: { revokedAt: new Date() },
        });
    }
    async forgotPassword(email) {
        this.requireEmail();
        const user = await this.prisma.user.findUnique({ where: { email }, select: { id: true, isActive: true } });
        if (!user?.isActive)
            return;
        await this.prisma.emailToken.updateMany({
            where: { userId: user.id, purpose: 'reset_password', usedAt: null },
            data: { usedAt: new Date() },
        });
        const { token, hash } = issueToken();
        await this.prisma.emailToken.create({
            data: {
                userId: user.id,
                purpose: 'reset_password',
                tokenHash: hash,
                expiresAt: new Date(Date.now() + RESET_TTL_MS),
            },
        });
        await this.mailer.send({
            to: email,
            subject: 'Where2Open: reset your password',
            body: 'Use this link within one hour to choose a new password. If you did not ask for it, ignore this message.',
            link: `${this.webBase}/reset-password?token=${token}`,
        });
    }
    async resetPassword(token, password) {
        const row = await this.takeToken(token, 'reset_password');
        const passwordHash = await hashPassword(password);
        await this.prisma.$transaction([
            this.prisma.user.update({
                where: { id: row.userId },
                data: { passwordHash, failedLogins: 0, lockedUntil: null, emailVerifiedAt: new Date() },
            }),
            this.prisma.session.updateMany({
                where: { userId: row.userId, revokedAt: null },
                data: { revokedAt: new Date() },
            }),
        ]);
        await this.recordSecurityEvent(row.userId, 'password_reset');
    }
    async changePassword(auth, currentPassword, newPassword, ip) {
        assertNotDemo(auth.user);
        const user = await this.prisma.user.findUniqueOrThrow({
            where: { id: auth.user.id },
            select: { passwordHash: true },
        });
        if (!user.passwordHash || !(await verifyPassword(currentPassword, user.passwordHash))) {
            throw new ApiError(403, 'wrong_password', 'The current password is not correct.');
        }
        if (await verifyPassword(newPassword, user.passwordHash)) {
            throw new ApiError(422, 'password_reused', 'Choose a password that is different from the current one.');
        }
        const passwordHash = await hashPassword(newPassword);
        await this.prisma.$transaction([
            this.prisma.user.update({ where: { id: auth.user.id }, data: { passwordHash } }),
            this.prisma.session.updateMany({
                where: { userId: auth.user.id, revokedAt: null, id: { not: auth.sessionId } },
                data: { revokedAt: new Date() },
            }),
        ]);
        await this.recordSecurityEvent(auth.user.id, 'password_changed', ip);
    }
    async requestEmailChange(auth, newEmail, password) {
        assertNotDemo(auth.user);
        this.requireEmail();
        const user = await this.prisma.user.findUniqueOrThrow({
            where: { id: auth.user.id },
            select: { passwordHash: true, email: true },
        });
        if (!user.passwordHash || !(await verifyPassword(password, user.passwordHash))) {
            throw new ApiError(403, 'wrong_password', 'The password is not correct.');
        }
        if (newEmail === user.email)
            throw new ApiError(422, 'validation_failed', 'This is already your email address.');
        const taken = await this.prisma.user.findUnique({ where: { email: newEmail }, select: { id: true } });
        if (taken) {
            await this.mailer.send({
                to: newEmail,
                subject: 'Where2Open: this address is already in use',
                body: 'Someone asked to use this address for another Where2Open account, but it already belongs to an account.',
                link: `${this.webBase}/login`,
            });
            return;
        }
        await this.issueEmailChange(auth.user.id, newEmail);
        await this.recordSecurityEvent(auth.user.id, 'email_change_requested');
    }
    async issueEmailChange(userId, newEmail) {
        await this.prisma.emailToken.updateMany({
            where: { userId, purpose: 'change_email', usedAt: null },
            data: { usedAt: new Date() },
        });
        const { token, hash } = issueToken();
        await this.prisma.emailToken.create({
            data: { userId, purpose: 'change_email', tokenHash: hash, newEmail, expiresAt: new Date(Date.now() + RESET_TTL_MS) },
        });
        await this.mailer.send({
            to: newEmail,
            subject: 'Where2Open: confirm your new email',
            body: 'Confirm this address to use it for your Where2Open account. The link works for one hour.',
            link: `${this.webBase}/confirm-email-change?token=${token}`,
        });
    }
    async pendingEmailChange(auth) {
        const row = await this.prisma.emailToken.findFirst({
            where: { userId: auth.user.id, purpose: 'change_email', usedAt: null, expiresAt: { gt: new Date() } },
            orderBy: { createdAt: 'desc' },
            select: { newEmail: true, expiresAt: true },
        });
        return row?.newEmail ? { newEmail: row.newEmail, expiresAt: row.expiresAt.toISOString() } : null;
    }
    async resendEmailChange(auth) {
        this.requireEmail();
        const pending = await this.pendingEmailChange(auth);
        if (!pending)
            throw new ApiError(404, 'no_pending_change', 'There is no pending email change.');
        const taken = await this.prisma.user.findUnique({ where: { email: pending.newEmail }, select: { id: true } });
        if (taken)
            throw new ApiError(409, 'email_taken', 'This address is already in use.');
        await this.issueEmailChange(auth.user.id, pending.newEmail);
    }
    async cancelEmailChange(auth) {
        const result = await this.prisma.emailToken.updateMany({
            where: { userId: auth.user.id, purpose: 'change_email', usedAt: null },
            data: { usedAt: new Date() },
        });
        if (result.count > 0)
            await this.recordSecurityEvent(auth.user.id, 'email_change_cancelled');
    }
    async confirmEmailChange(token) {
        const row = await this.takeToken(token, 'change_email');
        if (!row.newEmail)
            throw new ApiError(400, 'invalid_token', 'This link is invalid or has expired.');
        const previous = await this.prisma.user.findUniqueOrThrow({ where: { id: row.userId }, select: { email: true } });
        try {
            await this.prisma.$transaction([
                this.prisma.user.update({ where: { id: row.userId }, data: { email: row.newEmail, emailVerifiedAt: new Date() } }),
                this.prisma.session.updateMany({ where: { userId: row.userId, revokedAt: null }, data: { revokedAt: new Date() } }),
            ]);
        }
        catch (e) {
            if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
                throw new ApiError(409, 'email_taken', 'This address is already in use.');
            }
            throw e;
        }
        await this.recordSecurityEvent(row.userId, 'email_changed');
        await this.mailer.send({
            to: previous.email,
            subject: 'Where2Open: your email was changed',
            body: 'The email address for your Where2Open account was changed. If this was not you, contact support right away.',
            link: `${this.webBase}/login`,
        });
    }
    async listSessions(auth) {
        const rows = await this.prisma.session.findMany({
            where: { userId: auth.user.id, revokedAt: null, expiresAt: { gt: new Date() } },
            orderBy: { lastSeenAt: 'desc' },
        });
        return rows.map((s) => ({
            id: s.id,
            current: s.id === auth.sessionId,
            createdAt: s.createdAt,
            lastSeenAt: s.lastSeenAt,
            userAgent: s.userAgent,
            ip: s.ip,
        }));
    }
    async revokeSession(auth, sessionId) {
        const result = await this.prisma.session.updateMany({
            where: { id: sessionId, userId: auth.user.id, revokedAt: null },
            data: { revokedAt: new Date() },
        });
        if (result.count === 0)
            throw new ApiError(404, 'session_not_found', 'Session not found.');
        await this.recordSecurityEvent(auth.user.id, 'session_revoked');
    }
    async revokeOtherSessions(auth) {
        const result = await this.prisma.session.updateMany({
            where: { userId: auth.user.id, revokedAt: null, id: { not: auth.sessionId } },
            data: { revokedAt: new Date() },
        });
        if (result.count > 0)
            await this.recordSecurityEvent(auth.user.id, 'other_sessions_revoked');
        return result.count;
    }
    async completeOnboarding(auth, input) {
        await this.prisma.$transaction([
            this.prisma.userPreference.upsert({
                where: { userId: auth.user.id },
                create: {
                    userId: auth.user.id,
                    language: input.language,
                    mapPreferences: { businessInterests: input.businessInterests },
                },
                update: { language: input.language, mapPreferences: { businessInterests: input.businessInterests } },
            }),
            this.prisma.user.update({ where: { id: auth.user.id }, data: { onboardedAt: new Date() } }),
        ]);
        return this.refresh(auth.user.id);
    }
    async updateProfile(auth, input) {
        const preferences = {
            ...(input.language ? { language: input.language } : {}),
            ...(input.timezone ? { timezone: input.timezone } : {}),
        };
        await this.prisma.$transaction([
            this.prisma.user.update({
                where: { id: auth.user.id },
                data: { fullName: auth.user.isDemo ? undefined : input.fullName },
            }),
            ...(Object.keys(preferences).length
                ? [
                    this.prisma.userPreference.upsert({
                        where: { userId: auth.user.id },
                        create: { userId: auth.user.id, ...preferences },
                        update: preferences,
                    }),
                ]
                : []),
        ]);
        return this.refresh(auth.user.id);
    }
    async updatePreferences(auth, input) {
        const data = {
            ...(input.theme ? { theme: input.theme } : {}),
            ...(input.dateFormat ? { dateFormat: input.dateFormat } : {}),
            ...(input.numberFormat ? { numberFormat: input.numberFormat } : {}),
            ...(input.timezone ? { timezone: input.timezone } : {}),
        };
        await this.prisma.userPreference.upsert({
            where: { userId: auth.user.id },
            create: { userId: auth.user.id, ...data },
            update: data,
        });
        return this.refresh(auth.user.id);
    }
    async devInbox(email) {
        return this.prisma.devMail.findMany({
            where: { toEmail: email },
            orderBy: { createdAt: 'desc' },
            take: 20,
            select: { id: true, subject: true, body: true, link: true, createdAt: true },
        });
    }
    async refresh(userId) {
        const row = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, include: { preferences: true } });
        return toSessionUser(row);
    }
    async sendVerification(userId, email) {
        await this.prisma.emailToken.updateMany({
            where: { userId, purpose: 'verify_email', usedAt: null },
            data: { usedAt: new Date() },
        });
        const { token, hash } = issueToken();
        await this.prisma.emailToken.create({
            data: { userId, purpose: 'verify_email', tokenHash: hash, expiresAt: new Date(Date.now() + VERIFY_TTL_MS) },
        });
        await this.mailer.send({
            to: email,
            subject: 'Where2Open: confirm your email',
            body: 'Confirm your email address to finish creating your account. The link works for 24 hours.',
            link: `${this.webBase}/verify-email?token=${token}`,
        });
    }
    async takeToken(token, purpose) {
        const hash = hashToken(token);
        const row = await this.prisma.emailToken.findUnique({ where: { tokenHash: hash } });
        const bad = new ApiError(400, 'invalid_token', 'This link is invalid or has expired.');
        if (!row || row.purpose !== purpose || row.usedAt || row.expiresAt <= new Date())
            throw bad;
        const claimed = await this.prisma.emailToken.updateMany({
            where: { id: row.id, usedAt: null },
            data: { usedAt: new Date() },
        });
        if (claimed.count !== 1)
            throw bad;
        return { userId: row.userId, newEmail: row.newEmail };
    }
};
IdentityService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [PrismaService,
        Mailer,
        DemoPoolService,
        ConfigService])
], IdentityService);
export { IdentityService };
function invalidCredentials() {
    return new ApiError(401, 'invalid_credentials', 'The email or password is not correct.');
}
//# sourceMappingURL=identity.service.js.map