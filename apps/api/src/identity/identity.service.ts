import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  DATE_FORMATS,
  DEFAULT_TIMEZONE,
  NUMBER_FORMATS,
  THEMES,
  type DateFormat,
  type DemoAccountsResponse,
  type DemoLeaveReason,
  type Theme,
  type NumberFormat,
  type OnboardingRequest,
  type PendingEmailChange,
  type SecurityEventType,
  type SecurityEventView,
  type SessionUser,
  type UserRole,
} from '@where2open/contracts';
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

export interface ClientInfo {
  ip?: string;
  userAgent?: string;
}

export interface AuthContext {
  user: SessionUser;
  sessionId: string;
}

export interface SessionSummary {
  id: string;
  current: boolean;
  createdAt: Date;
  lastSeenAt: Date;
  userAgent: string | null;
  ip: string | null;
}

type UserRow = Prisma.UserGetPayload<{ include: { preferences: true } }>;

function toSessionUser(row: UserRow): SessionUser {
  return {
    id: row.id,
    email: row.email,
    fullName: row.fullName,
    role: row.role as UserRole,
    emailVerified: row.emailVerifiedAt !== null,
    onboarded: row.onboardedAt !== null,
    isDemo: row.isDemo,
    language: row.preferences?.language === 'km' ? 'km' : 'en',
    timezone: row.preferences?.timezone ?? DEFAULT_TIMEZONE,
    dateFormat: (DATE_FORMATS as readonly string[]).includes(row.preferences?.dateFormat ?? '')
      ? (row.preferences?.dateFormat as DateFormat)
      : 'dmy',
    numberFormat: (NUMBER_FORMATS as readonly string[]).includes(row.preferences?.numberFormat ?? '')
      ? (row.preferences?.numberFormat as NumberFormat)
      : 'comma_dot',
    theme: (THEMES as readonly string[]).includes(row.preferences?.theme ?? '')
      ? (row.preferences?.theme as Theme)
      : 'system',
  };
}

const SECURITY_EVENT_RETENTION_MS = 180 * DAY_MS;

@Injectable()
export class IdentityService {
  private readonly webBase: string;
  private readonly sessionTtlMs: number;
  private readonly emailDisabled: boolean;

  constructor(
    private readonly prisma: PrismaService,
    private readonly mailer: Mailer,
    private readonly demo: DemoPoolService,
    config: ConfigService,
  ) {
    this.webBase = (config.get<string>('WEB_BASE_URL') ?? 'http://localhost:3000').replace(/\/+$/, '');
    this.emailDisabled = config.get<string>('EMAIL_DELIVERY') === 'disabled';
    this.sessionTtlMs = positiveInt(config.get<string>('SESSION_TTL_DAYS'), 30) * DAY_MS || SESSION_TTL_MS;
  }

  emailDelivery(): 'enabled' | 'disabled' {
    return this.emailDisabled ? 'disabled' : 'enabled';
  }

  demoEnabled(): boolean {
    return this.demo.enabled();
  }

  /** The demo accounts nobody is using right now, for the chooser on the sign-in page. */
  async demoAccounts(): Promise<DemoAccountsResponse> {
    if (!this.demo.enabled()) throw new ApiError(404, 'not_found', 'Not found.');
    return this.demo.available();
  }

  /** Only a shared demo account is affected: an ordinary account keeps its session when the page is closed. */
  async demoLeave(auth: AuthContext, reason: DemoLeaveReason): Promise<void> {
    if (auth.user.isDemo) await this.demo.leave(auth.sessionId, reason);
  }

  async demoStay(auth: AuthContext): Promise<void> {
    if (auth.user.isDemo) await this.demo.stay(auth.sessionId);
  }

  /** Signs a visitor in to a shared demo account, with a shorter session than a normal sign-in (D-56). */
  async demoLogin(client: ClientInfo, account?: string): Promise<{ token: string; ttlMs: number; user: SessionUser }> {
    if (!this.demo.enabled()) throw new ApiError(404, 'not_found', 'Not found.');
    const claimed = await this.demo.claim(client, account);
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: claimed.userId }, include: { preferences: true } });
    return { token: claimed.token, ttlMs: claimed.ttlMs, user: toSessionUser(user) };
  }

  /** In a pilot without a mail sender every flow that depends on an email link is closed, with one clear message. */
  private requireEmail(): void {
    if (this.emailDisabled) {
      throw new ApiError(503, 'email_disabled', 'Email confirmation is disabled in this pilot. Use the demo accounts.');
    }
  }

  /** Always answers the same way, so the form cannot be used to find out which emails have accounts. */
  async register(input: { fullName: string; email: string; password: string }): Promise<void> {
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

  async resendVerification(email: string): Promise<void> {
    this.requireEmail();
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true, emailVerifiedAt: true, deletedAt: true },
    });
    if (user && !user.deletedAt && !user.emailVerifiedAt) await this.sendVerification(user.id, email);
  }

  async verifyEmail(token: string): Promise<void> {
    const row = await this.takeToken(token, 'verify_email');
    await this.prisma.user.update({ where: { id: row.userId }, data: { emailVerifiedAt: new Date() } });
  }

  /**
   * Counts the attempt before the password is checked, in one statement, so parallel guesses cannot all pass the lock
   * check. A correct password resets the count.
   */
  private async claimLoginAttempt(userId: string): Promise<void> {
    const open = { OR: [{ lockedUntil: null }, { lockedUntil: { lte: new Date() } }] };
    const claimed = await this.prisma.user.updateMany({
      where: { id: userId, failedLogins: { lt: MAX_FAILED_LOGINS }, ...open },
      data: { failedLogins: { increment: 1 } },
    });
    if (claimed.count === 1) return;
    await this.prisma.user.updateMany({
      where: { id: userId, failedLogins: { gte: MAX_FAILED_LOGINS }, ...open },
      data: { failedLogins: 0, lockedUntil: new Date(Date.now() + LOCK_MS) },
    });
    throw new ApiError(429, 'account_locked', 'Too many failed sign-ins. Try again in a few minutes.');
  }

  async login(email: string, password: string, client: ClientInfo): Promise<{ token: string; user: SessionUser }> {
    const user = await this.prisma.user.findUnique({ where: { email }, include: { preferences: true } });
    if (!user?.passwordHash || !user.isActive || user.isDemo) {
      await burnPasswordCheck(password);
      throw invalidCredentials();
    }
    await this.claimLoginAttempt(user.id);
    let matches: boolean;
    try {
      matches = await verifyPassword(password, user.passwordHash);
    } catch (error) {
      await this.prisma.user.updateMany({ where: { id: user.id, failedLogins: { gt: 0 } }, data: { failedLogins: { decrement: 1 } } });
      throw error;
    }
    if (!matches) {
      await this.prisma.user.updateMany({
        where: { id: user.id, failedLogins: { gte: MAX_FAILED_LOGINS } },
        data: { failedLogins: 0, lockedUntil: new Date(Date.now() + LOCK_MS) },
      });
      await this.recordSecurityEvent(user.id, 'login_failed', client.ip);
      throw invalidCredentials();
    }
    if (!user.emailVerifiedAt) {
      throw new ApiError(403, 'email_not_verified', 'Verify your email before signing in.');
    }
    await this.prisma.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null } });
    const { token, hash } = issueToken();
    await this.prisma.session.deleteMany({ where: { userId: user.id, expiresAt: { lt: new Date() } } });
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

  /** Only events the backend really observed are stored. Old rows are trimmed on write, so the table stays small. */
  private async recordSecurityEvent(userId: string, type: SecurityEventType, ip?: string | null): Promise<void> {
    await this.prisma.securityEvent.create({ data: { userId, type, ip: ip?.slice(0, 64) ?? null } });
    await this.prisma.securityEvent.deleteMany({
      where: { userId, createdAt: { lt: new Date(Date.now() - SECURITY_EVENT_RETENTION_MS) } },
    });
  }

  async securityActivity(auth: AuthContext): Promise<SecurityEventView[]> {
    const rows = await this.prisma.securityEvent.findMany({
      where: { userId: auth.user.id },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
    return rows.map((r) => ({
      id: r.id,
      type: r.type as SecurityEventType,
      ip: r.ip,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  async authenticate(token: string): Promise<AuthContext | null> {
    const session = await this.prisma.session.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { user: { include: { preferences: true } } },
    });
    const now = new Date();
    if (!session || session.revokedAt || session.expiresAt <= now || !session.user.isActive) return null;
    if (now.getTime() - session.lastSeenAt.getTime() > TOUCH_AFTER_MS) {
      await this.prisma.session.update({ where: { id: session.id }, data: { lastSeenAt: now } });
    }
    return { user: toSessionUser(session.user), sessionId: session.id };
  }

  async logout(sessionId: string): Promise<void> {
    await this.prisma.session.updateMany({
      where: { id: sessionId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async forgotPassword(email: string): Promise<void> {
    this.requireEmail();
    const user = await this.prisma.user.findUnique({ where: { email }, select: { id: true, isActive: true } });
    if (!user?.isActive) return;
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

  async resetPassword(token: string, password: string): Promise<void> {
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

  async changePassword(auth: AuthContext, currentPassword: string, newPassword: string, ip?: string): Promise<void> {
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

  /** Answers the same way whether or not the new address is already taken, so it cannot be used to probe for accounts. */
  async requestEmailChange(auth: AuthContext, newEmail: string, password: string): Promise<void> {
    assertNotDemo(auth.user);
    this.requireEmail();
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: auth.user.id },
      select: { passwordHash: true, email: true },
    });
    if (!user.passwordHash || !(await verifyPassword(password, user.passwordHash))) {
      throw new ApiError(403, 'wrong_password', 'The password is not correct.');
    }
    if (newEmail === user.email) throw new ApiError(422, 'validation_failed', 'This is already your email address.');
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

  private async issueEmailChange(userId: string, newEmail: string): Promise<void> {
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

  /** The newest unused, unexpired change request. Expired or used rows are not reported as pending. */
  async pendingEmailChange(auth: AuthContext): Promise<PendingEmailChange | null> {
    const row = await this.prisma.emailToken.findFirst({
      where: { userId: auth.user.id, purpose: 'change_email', usedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
      select: { newEmail: true, expiresAt: true },
    });
    return row?.newEmail ? { newEmail: row.newEmail, expiresAt: row.expiresAt.toISOString() } : null;
  }

  async resendEmailChange(auth: AuthContext): Promise<void> {
    this.requireEmail();
    const pending = await this.pendingEmailChange(auth);
    if (!pending) throw new ApiError(404, 'no_pending_change', 'There is no pending email change.');
    const taken = await this.prisma.user.findUnique({ where: { email: pending.newEmail }, select: { id: true } });
    if (taken) throw new ApiError(409, 'email_taken', 'This address is already in use.');
    await this.issueEmailChange(auth.user.id, pending.newEmail);
  }

  async cancelEmailChange(auth: AuthContext): Promise<void> {
    const result = await this.prisma.emailToken.updateMany({
      where: { userId: auth.user.id, purpose: 'change_email', usedAt: null },
      data: { usedAt: new Date() },
    });
    if (result.count > 0) await this.recordSecurityEvent(auth.user.id, 'email_change_cancelled');
  }

  async confirmEmailChange(token: string): Promise<void> {
    const row = await this.takeToken(token, 'change_email');
    if (!row.newEmail) throw new ApiError(400, 'invalid_token', 'This link is invalid or has expired.');
    const previous = await this.prisma.user.findUniqueOrThrow({ where: { id: row.userId }, select: { email: true } });
    try {
      await this.prisma.$transaction([
        this.prisma.user.update({ where: { id: row.userId }, data: { email: row.newEmail, emailVerifiedAt: new Date() } }),
        this.prisma.session.updateMany({ where: { userId: row.userId, revokedAt: null }, data: { revokedAt: new Date() } }),
      ]);
    } catch (e) {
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

  async listSessions(auth: AuthContext): Promise<SessionSummary[]> {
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

  /** Scoped by user id, so one account can never revoke another account's session. */
  async revokeSession(auth: AuthContext, sessionId: string): Promise<void> {
    const result = await this.prisma.session.updateMany({
      where: { id: sessionId, userId: auth.user.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (result.count === 0) throw new ApiError(404, 'session_not_found', 'Session not found.');
    await this.recordSecurityEvent(auth.user.id, 'session_revoked');
  }

  /** Keeps the session making the request. Returns how many other sessions were signed out. */
  async revokeOtherSessions(auth: AuthContext): Promise<number> {
    const result = await this.prisma.session.updateMany({
      where: { userId: auth.user.id, revokedAt: null, id: { not: auth.sessionId } },
      data: { revokedAt: new Date() },
    });
    if (result.count > 0) await this.recordSecurityEvent(auth.user.id, 'other_sessions_revoked');
    return result.count;
  }

  async completeOnboarding(auth: AuthContext, input: OnboardingRequest): Promise<SessionUser> {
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

  async updateProfile(
    auth: AuthContext,
    input: { fullName: string; language?: 'en' | 'km'; timezone?: string },
  ): Promise<SessionUser> {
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

  /** Display preferences only. They never change stored timestamps, billing dates or quota periods. */
  async updatePreferences(
    auth: AuthContext,
    input: { dateFormat?: DateFormat; numberFormat?: NumberFormat; theme?: Theme; timezone?: string },
  ): Promise<SessionUser> {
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

  async devInbox(email: string) {
    return this.prisma.devMail.findMany({
      where: { toEmail: email },
      orderBy: { createdAt: 'desc' },
      take: 20,
      select: { id: true, subject: true, body: true, link: true, createdAt: true },
    });
  }

  private async refresh(userId: string): Promise<SessionUser> {
    const row = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, include: { preferences: true } });
    return toSessionUser(row);
  }

  private async sendVerification(userId: string, email: string): Promise<void> {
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

  /** Marks a token used in one atomic update, so a link cannot be replayed even by two parallel requests. */
  private async takeToken(
    token: string,
    purpose: 'verify_email' | 'reset_password' | 'change_email',
  ): Promise<{ userId: string; newEmail: string | null }> {
    const hash = hashToken(token);
    const row = await this.prisma.emailToken.findUnique({ where: { tokenHash: hash } });
    const bad = new ApiError(400, 'invalid_token', 'This link is invalid or has expired.');
    if (!row || row.purpose !== purpose || row.usedAt || row.expiresAt <= new Date()) throw bad;
    const claimed = await this.prisma.emailToken.updateMany({
      where: { id: row.id, usedAt: null },
      data: { usedAt: new Date() },
    });
    if (claimed.count !== 1) throw bad;
    return { userId: row.userId, newEmail: row.newEmail };
  }
}

function invalidCredentials(): ApiError {
  return new ApiError(401, 'invalid_credentials', 'The email or password is not correct.');
}
