var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query, Req, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { changePasswordSchema, demoLeaveSchema, demoLoginSchema, emailChangeSchema, emailSchema, forgotPasswordSchema, loginSchema, onboardingSchema, registerSchema, resetPasswordSchema, updatePreferencesSchema, updateProfileSchema, verifyEmailSchema, } from '@where2open/contracts';
import { ApiError } from '../common/api-error.js';
import { positiveInt } from '../common/env.js';
import { RateLimit } from '../common/rate-limit.guard.js';
import { parseOrThrow } from '../common/zod.js';
import { IdentityService } from './identity.service.js';
import { Auth, Authenticated, SESSION_COOKIE } from './session.guard.js';
let IdentityController = class IdentityController {
    identity;
    config;
    constructor(identity, config) {
        this.identity = identity;
        this.config = config;
    }
    features() {
        return { emailDelivery: this.identity.emailDelivery(), demo: this.identity.demoEnabled() };
    }
    demoAccounts() {
        return this.identity.demoAccounts();
    }
    async demo(body, req, res) {
        const { account } = parseOrThrow(demoLoginSchema, body ?? {});
        const { token, ttlMs, user } = await this.identity.demoLogin({ ip: req.ip, userAgent: req.headers['user-agent'] }, account);
        res.cookie(SESSION_COOKIE, token, { ...this.cookieOptions(), maxAge: ttlMs });
        return { user };
    }
    async register(body) {
        await this.identity.register(parseOrThrow(registerSchema, body));
        return { status: 'check_email' };
    }
    async resend(body) {
        await this.identity.resendVerification(parseOrThrow(forgotPasswordSchema, body).email);
        return { status: 'check_email' };
    }
    async verify(body) {
        await this.identity.verifyEmail(parseOrThrow(verifyEmailSchema, body).token);
        return { status: 'verified' };
    }
    async login(body, req, res) {
        const { email, password } = parseOrThrow(loginSchema, body);
        const { token, user } = await this.identity.login(email, password, {
            ip: req.ip,
            userAgent: req.headers['user-agent'],
        });
        res.cookie(SESSION_COOKIE, token, this.cookieOptions());
        return { user };
    }
    async logout(auth, res) {
        await this.identity.logout(auth.sessionId);
        res.clearCookie(SESSION_COOKIE, { ...this.cookieOptions(), maxAge: undefined });
    }
    async demoLeave(auth, body) {
        await this.identity.demoLeave(auth, parseOrThrow(demoLeaveSchema, body ?? {}).reason);
    }
    async demoStay(auth) {
        await this.identity.demoStay(auth);
    }
    async forgot(body) {
        await this.identity.forgotPassword(parseOrThrow(forgotPasswordSchema, body).email);
        return { status: 'check_email' };
    }
    async reset(body) {
        const { token, password } = parseOrThrow(resetPasswordSchema, body);
        await this.identity.resetPassword(token, password);
        return { status: 'password_changed' };
    }
    me(auth) {
        return { user: auth.user };
    }
    async profile(auth, body) {
        return { user: await this.identity.updateProfile(auth, parseOrThrow(updateProfileSchema, body)) };
    }
    async onboarding(auth, body) {
        return { user: await this.identity.completeOnboarding(auth, parseOrThrow(onboardingSchema, body)) };
    }
    async password(auth, body, req) {
        const { currentPassword, newPassword } = parseOrThrow(changePasswordSchema, body);
        await this.identity.changePassword(auth, currentPassword, newPassword, req.ip);
    }
    async preferences(auth, body) {
        return { user: await this.identity.updatePreferences(auth, parseOrThrow(updatePreferencesSchema, body)) };
    }
    async pendingEmail(auth) {
        return { pending: await this.identity.pendingEmailChange(auth) };
    }
    async resendEmail(auth) {
        await this.identity.resendEmailChange(auth);
        return { status: 'check_email' };
    }
    async cancelEmail(auth) {
        await this.identity.cancelEmailChange(auth);
    }
    async securityActivity(auth) {
        return { items: await this.identity.securityActivity(auth) };
    }
    async revokeOthers(auth) {
        return { revoked: await this.identity.revokeOtherSessions(auth) };
    }
    async emailChange(auth, body) {
        const { newEmail, password } = parseOrThrow(emailChangeSchema, body);
        await this.identity.requestEmailChange(auth, newEmail, password);
        return { status: 'check_email' };
    }
    async confirmEmailChange(body) {
        await this.identity.confirmEmailChange(parseOrThrow(verifyEmailSchema, body).token);
        return { status: 'email_changed' };
    }
    async sessions(auth) {
        return { items: await this.identity.listSessions(auth) };
    }
    async revoke(auth, id) {
        await this.identity.revokeSession(auth, id);
    }
    async inbox(email) {
        if (this.config.get('MAIL_TRANSPORT', 'dev') !== 'dev' ||
            this.config.get('NODE_ENV') === 'production') {
            throw new ApiError(404, 'not_found', 'Not found.');
        }
        return { items: await this.identity.devInbox(parseOrThrow(emailSchema, email)) };
    }
    cookieOptions() {
        const secure = this.config.get('COOKIE_SECURE') === 'true' || this.config.get('NODE_ENV') === 'production';
        const days = positiveInt(this.config.get('SESSION_TTL_DAYS'), 30);
        return { httpOnly: true, secure, sameSite: 'lax', path: '/', maxAge: days * 24 * 60 * 60 * 1000 };
    }
};
__decorate([
    Get('features'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], IdentityController.prototype, "features", null);
__decorate([
    Get('auth/demo/accounts'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], IdentityController.prototype, "demoAccounts", null);
__decorate([
    Post('auth/demo'),
    RateLimit('auth'),
    HttpCode(200),
    __param(0, Body()),
    __param(1, Req()),
    __param(2, Res({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object, Object]),
    __metadata("design:returntype", Promise)
], IdentityController.prototype, "demo", null);
__decorate([
    Post('auth/register'),
    RateLimit('auth'),
    HttpCode(202),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], IdentityController.prototype, "register", null);
__decorate([
    Post('auth/resend-verification'),
    RateLimit('auth'),
    HttpCode(202),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], IdentityController.prototype, "resend", null);
__decorate([
    Post('auth/verify-email'),
    RateLimit('auth'),
    HttpCode(200),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], IdentityController.prototype, "verify", null);
__decorate([
    Post('auth/login'),
    RateLimit('auth'),
    HttpCode(200),
    __param(0, Body()),
    __param(1, Req()),
    __param(2, Res({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object, Object]),
    __metadata("design:returntype", Promise)
], IdentityController.prototype, "login", null);
__decorate([
    Post('auth/logout'),
    Authenticated(),
    HttpCode(204),
    __param(0, Auth()),
    __param(1, Res({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], IdentityController.prototype, "logout", null);
__decorate([
    Post('auth/demo/leave'),
    Authenticated(),
    HttpCode(204),
    __param(0, Auth()),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], IdentityController.prototype, "demoLeave", null);
__decorate([
    Post('auth/demo/stay'),
    Authenticated(),
    HttpCode(204),
    __param(0, Auth()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], IdentityController.prototype, "demoStay", null);
__decorate([
    Post('auth/forgot-password'),
    RateLimit('auth'),
    HttpCode(202),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], IdentityController.prototype, "forgot", null);
__decorate([
    Post('auth/reset-password'),
    RateLimit('auth'),
    HttpCode(200),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], IdentityController.prototype, "reset", null);
__decorate([
    Get('me'),
    Authenticated(),
    __param(0, Auth()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], IdentityController.prototype, "me", null);
__decorate([
    Put('me/profile'),
    Authenticated(),
    __param(0, Auth()),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], IdentityController.prototype, "profile", null);
__decorate([
    Post('me/onboarding'),
    Authenticated(),
    HttpCode(200),
    __param(0, Auth()),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], IdentityController.prototype, "onboarding", null);
__decorate([
    Post('me/password'),
    Authenticated(),
    RateLimit('auth'),
    HttpCode(204),
    __param(0, Auth()),
    __param(1, Body()),
    __param(2, Req()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object, Object]),
    __metadata("design:returntype", Promise)
], IdentityController.prototype, "password", null);
__decorate([
    Put('me/preferences'),
    Authenticated(),
    __param(0, Auth()),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], IdentityController.prototype, "preferences", null);
__decorate([
    Get('me/email-change'),
    Authenticated(),
    __param(0, Auth()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], IdentityController.prototype, "pendingEmail", null);
__decorate([
    Post('me/email-change/resend'),
    Authenticated(),
    RateLimit('auth'),
    HttpCode(202),
    __param(0, Auth()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], IdentityController.prototype, "resendEmail", null);
__decorate([
    Delete('me/email-change'),
    Authenticated(),
    HttpCode(204),
    __param(0, Auth()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], IdentityController.prototype, "cancelEmail", null);
__decorate([
    Get('me/security-activity'),
    Authenticated(),
    __param(0, Auth()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], IdentityController.prototype, "securityActivity", null);
__decorate([
    Post('me/sessions/revoke-others'),
    Authenticated(),
    RateLimit('auth'),
    __param(0, Auth()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], IdentityController.prototype, "revokeOthers", null);
__decorate([
    Post('me/email-change'),
    Authenticated(),
    RateLimit('auth'),
    HttpCode(202),
    __param(0, Auth()),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], IdentityController.prototype, "emailChange", null);
__decorate([
    Post('auth/confirm-email-change'),
    RateLimit('auth'),
    HttpCode(200),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], IdentityController.prototype, "confirmEmailChange", null);
__decorate([
    Get('me/sessions'),
    Authenticated(),
    __param(0, Auth()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], IdentityController.prototype, "sessions", null);
__decorate([
    Delete('me/sessions/:id'),
    Authenticated(),
    HttpCode(204),
    __param(0, Auth()),
    __param(1, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], IdentityController.prototype, "revoke", null);
__decorate([
    Get('dev/inbox'),
    __param(0, Query('email')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], IdentityController.prototype, "inbox", null);
IdentityController = __decorate([
    Controller(),
    __metadata("design:paramtypes", [IdentityService,
        ConfigService])
], IdentityController);
export { IdentityController };
//# sourceMappingURL=identity.controller.js.map