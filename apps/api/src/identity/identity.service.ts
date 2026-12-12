import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { OnboardingRequest, SessionUser, UserRole } from '@where2open/contracts';
import { ApiError } from '../common/api-error.js';
import { positiveInt } from '../common/env.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { Mailer } from './mailer.js';
import { burnPasswordCheck, hashPassword, verifyPassword } from './password.js';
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
    language: row.preferences?.language === 'km' ? 'km' : 'en',
  };
}

@Injectable()
export class IdentityService {
  private readonly webBase: string;
  private readonly sessionTtlMs: number;
  private readonly emailDisabled: boolean;

  constructor(
    private readonly prisma: PrismaService,
    private readonly mailer: Mailer,
    config: ConfigService,
  ) {
    this.webBase = (config.get<string>('WEB_BASE_URL') ?? 'http://localhost:3000').replace(/\/+$/, '');
    this.emailDisabled = config.get<string>('EMAIL_DELIVERY') === 'disabled';
    this.sessionTtlMs = positiveInt(config.get<string>('SESSION_TTL_DAYS'), 30) * DAY_MS || SESSION_TTL_MS;
  }

  emailDelivery(): 'enabled' | 'disabled' {
    return this.emailDisabled ? 'disabled' : 'enabled';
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
    const user = await this.prisma.user.findUnique({ where: { email }, select: { id: true, emailVerifiedAt: true } });
    if (user && !user.emailVerifiedAt) await this.sendVerification(user.id, email);
  }

  async verifyEmail(token: string): Promise<void> {
    const row = await this.takeToken(token, 'verify_email');
    await this.prisma.user.update({ where: { id: row.userId }, data: { emailVerifiedAt: new Date() } });
  }

  async login(email: string, password: string, client: ClientInfo): Promise<{ token: string; user: SessionUser }> {
    const user = await this.prisma.user.findUnique({ where: { email }, include: { preferences: true } });
    if (!user?.passwordHash || !user.isActive) {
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
        data:
          failed >= MAX_FAILED_LOGINS
            ? { failedLogins: 0, lockedUntil: new Date(Date.now() + LOCK_MS) }
            : { failedLogins: failed },
      });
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
    return { token, user: toSessionUser(user) };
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
  }

  async changePassword(auth: AuthContext, currentPassword: string, newPassword: string): Promise<void> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: auth.user.id },
      select: { passwordHash: true },
    });
    if (!user.passwordHash || !(await verifyPassword(currentPassword, user.passwordHash))) {
      throw new ApiError(403, 'wrong_password', 'The current password is not correct.');
    }
    const passwordHash = await hashPassword(newPassword);
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: auth.user.id }, data: { passwordHash } }),
      this.prisma.session.updateMany({
        where: { userId: auth.user.id, revokedAt: null, id: { not: auth.sessionId } },
        data: { revokedAt: new Date() },
      }),
    ]);
  }

  /** Answers the same way whether or not the new address is already taken, so it cannot be used to probe for accounts. */
  async requestEmailChange(auth: AuthContext, newEmail: string, password: string): Promise<void> {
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
    await this.prisma.emailToken.updateMany({
      where: { userId: auth.user.id, purpose: 'change_email', usedAt: null },
      data: { usedAt: new Date() },
    });
    const { token, hash } = issueToken();
    await this.prisma.emailToken.create({
      data: {
        userId: auth.user.id,
        purpose: 'change_email',
        tokenHash: hash,
        newEmail,
        expiresAt: new Date(Date.now() + RESET_TTL_MS),
      },
    });
    await this.mailer.send({
      to: newEmail,
      subject: 'Where2Open: confirm your new email',
      body: 'Confirm this address to use it for your Where2Open account. The link works for one hour.',
      link: `${this.webBase}/confirm-email-change?token=${token}`,
    });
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

  async updateProfile(auth: AuthContext, input: { fullName: string; language?: 'en' | 'km' }): Promise<SessionUser> {
    await this.prisma.user.update({ where: { id: auth.user.id }, data: { fullName: input.fullName } });
    if (input.language) {
      await this.prisma.userPreference.upsert({
        where: { userId: auth.user.id },
        create: { userId: auth.user.id, language: input.language },
        update: { language: input.language },
      });
    }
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
