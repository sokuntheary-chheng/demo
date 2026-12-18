import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query, Req, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  changePasswordSchema,
  demoLeaveSchema,
  demoLoginSchema,
  emailChangeSchema,
  emailSchema,
  forgotPasswordSchema,
  loginSchema,
  onboardingSchema,
  registerSchema,
  resetPasswordSchema,
  updatePreferencesSchema,
  updateProfileSchema,
  verifyEmailSchema,
} from '@where2open/contracts';
import type { Request, Response } from 'express';
import { ApiError } from '../common/api-error.js';
import { positiveInt } from '../common/env.js';
import { RateLimit } from '../common/rate-limit.guard.js';
import { parseOrThrow } from '../common/zod.js';
import { IdentityService, type AuthContext } from './identity.service.js';
import { Auth, Authenticated, SESSION_COOKIE } from './session.guard.js';

@Controller()
export class IdentityController {
  constructor(
    private readonly identity: IdentityService,
    private readonly config: ConfigService,
  ) {}

  @Get('features')
  features() {
    return { emailDelivery: this.identity.emailDelivery(), demo: this.identity.demoEnabled() };
  }

  @Get('auth/demo/accounts')
  demoAccounts() {
    return this.identity.demoAccounts();
  }

  @Post('auth/demo')
  @RateLimit('auth')
  @HttpCode(200)
  async demo(@Body() body: unknown, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const { account } = parseOrThrow(demoLoginSchema, body ?? {});
    const { token, ttlMs, user } = await this.identity.demoLogin({ ip: req.ip, userAgent: req.headers['user-agent'] }, account);
    res.cookie(SESSION_COOKIE, token, { ...this.cookieOptions(), maxAge: ttlMs });
    return { user };
  }

  @Post('auth/register')
  @RateLimit('auth')
  @HttpCode(202)
  async register(@Body() body: unknown) {
    await this.identity.register(parseOrThrow(registerSchema, body));
    return { status: 'check_email' };
  }

  @Post('auth/resend-verification')
  @RateLimit('auth')
  @HttpCode(202)
  async resend(@Body() body: unknown) {
    await this.identity.resendVerification(parseOrThrow(forgotPasswordSchema, body).email);
    return { status: 'check_email' };
  }

  @Post('auth/verify-email')
  @RateLimit('auth')
  @HttpCode(200)
  async verify(@Body() body: unknown) {
    await this.identity.verifyEmail(parseOrThrow(verifyEmailSchema, body).token);
    return { status: 'verified' };
  }

  @Post('auth/login')
  @RateLimit('auth')
  @HttpCode(200)
  async login(@Body() body: unknown, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const { email, password } = parseOrThrow(loginSchema, body);
    const { token, user } = await this.identity.login(email, password, {
      ip: req.ip,
      userAgent: req.headers['user-agent'],
    });
    res.cookie(SESSION_COOKIE, token, this.cookieOptions());
    return { user };
  }

  @Post('auth/logout')
  @Authenticated()
  @HttpCode(204)
  async logout(@Auth() auth: AuthContext, @Res({ passthrough: true }) res: Response) {
    await this.identity.logout(auth.sessionId);
    res.clearCookie(SESSION_COOKIE, { ...this.cookieOptions(), maxAge: undefined });
  }

  @Post('auth/demo/leave')
  @Authenticated()
  @HttpCode(204)
  async demoLeave(@Auth() auth: AuthContext, @Body() body: unknown) {
    await this.identity.demoLeave(auth, parseOrThrow(demoLeaveSchema, body ?? {}).reason);
  }

  @Post('auth/demo/stay')
  @Authenticated()
  @HttpCode(204)
  async demoStay(@Auth() auth: AuthContext) {
    await this.identity.demoStay(auth);
  }

  @Post('auth/forgot-password')
  @RateLimit('auth')
  @HttpCode(202)
  async forgot(@Body() body: unknown) {
    await this.identity.forgotPassword(parseOrThrow(forgotPasswordSchema, body).email);
    return { status: 'check_email' };
  }

  @Post('auth/reset-password')
  @RateLimit('auth')
  @HttpCode(200)
  async reset(@Body() body: unknown) {
    const { token, password } = parseOrThrow(resetPasswordSchema, body);
    await this.identity.resetPassword(token, password);
    return { status: 'password_changed' };
  }

  @Get('me')
  @Authenticated()
  me(@Auth() auth: AuthContext) {
    return { user: auth.user };
  }

  @Put('me/profile')
  @Authenticated()
  async profile(@Auth() auth: AuthContext, @Body() body: unknown) {
    return { user: await this.identity.updateProfile(auth, parseOrThrow(updateProfileSchema, body)) };
  }

  @Post('me/onboarding')
  @Authenticated()
  @HttpCode(200)
  async onboarding(@Auth() auth: AuthContext, @Body() body: unknown) {
    return { user: await this.identity.completeOnboarding(auth, parseOrThrow(onboardingSchema, body)) };
  }

  @Post('me/password')
  @Authenticated()
  @RateLimit('auth')
  @HttpCode(204)
  async password(@Auth() auth: AuthContext, @Body() body: unknown, @Req() req: Request) {
    const { currentPassword, newPassword } = parseOrThrow(changePasswordSchema, body);
    await this.identity.changePassword(auth, currentPassword, newPassword, req.ip);
  }

  @Put('me/preferences')
  @Authenticated()
  async preferences(@Auth() auth: AuthContext, @Body() body: unknown) {
    return { user: await this.identity.updatePreferences(auth, parseOrThrow(updatePreferencesSchema, body)) };
  }

  @Get('me/email-change')
  @Authenticated()
  async pendingEmail(@Auth() auth: AuthContext) {
    return { pending: await this.identity.pendingEmailChange(auth) };
  }

  @Post('me/email-change/resend')
  @Authenticated()
  @RateLimit('auth')
  @HttpCode(202)
  async resendEmail(@Auth() auth: AuthContext) {
    await this.identity.resendEmailChange(auth);
    return { status: 'check_email' };
  }

  @Delete('me/email-change')
  @Authenticated()
  @HttpCode(204)
  async cancelEmail(@Auth() auth: AuthContext) {
    await this.identity.cancelEmailChange(auth);
  }

  @Get('me/security-activity')
  @Authenticated()
  async securityActivity(@Auth() auth: AuthContext) {
    return { items: await this.identity.securityActivity(auth) };
  }

  @Post('me/sessions/revoke-others')
  @Authenticated()
  @RateLimit('auth')
  async revokeOthers(@Auth() auth: AuthContext) {
    return { revoked: await this.identity.revokeOtherSessions(auth) };
  }

  @Post('me/email-change')
  @Authenticated()
  @RateLimit('auth')
  @HttpCode(202)
  async emailChange(@Auth() auth: AuthContext, @Body() body: unknown) {
    const { newEmail, password } = parseOrThrow(emailChangeSchema, body);
    await this.identity.requestEmailChange(auth, newEmail, password);
    return { status: 'check_email' };
  }

  @Post('auth/confirm-email-change')
  @RateLimit('auth')
  @HttpCode(200)
  async confirmEmailChange(@Body() body: unknown) {
    await this.identity.confirmEmailChange(parseOrThrow(verifyEmailSchema, body).token);
    return { status: 'email_changed' };
  }

  @Get('me/sessions')
  @Authenticated()
  async sessions(@Auth() auth: AuthContext) {
    return { items: await this.identity.listSessions(auth) };
  }

  @Delete('me/sessions/:id')
  @Authenticated()
  @HttpCode(204)
  async revoke(@Auth() auth: AuthContext, @Param('id') id: string) {
    await this.identity.revokeSession(auth, id);
  }

  @Get('dev/inbox')
  async inbox(@Query('email') email: string | undefined) {
    if (
      this.config.get<string>('MAIL_TRANSPORT', 'dev') !== 'dev' ||
      this.config.get<string>('NODE_ENV') === 'production'
    ) {
      throw new ApiError(404, 'not_found', 'Not found.');
    }
    return { items: await this.identity.devInbox(parseOrThrow(emailSchema, email)) };
  }

  private cookieOptions() {
    const secure =
      this.config.get<string>('COOKIE_SECURE') === 'true' || this.config.get<string>('NODE_ENV') === 'production';
    const days = positiveInt(this.config.get<string>('SESSION_TTL_DAYS'), 30);
    return { httpOnly: true, secure, sameSite: 'lax' as const, path: '/', maxAge: days * 24 * 60 * 60 * 1000 };
  }
}
