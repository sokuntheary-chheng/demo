import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { DemoAccountsResponse, DemoLeaveReason } from '@where2open/contracts';
import { ApiError } from '../common/api-error.js';
import { positiveInt } from '../common/env.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { eraseDemoData } from './demo-erase.js';
import { seedDemoSamples } from './demo-samples.js';
import { issueToken } from './tokens.js';

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const SWEEP_MS = 10 * 60 * 1000;
const CLOSING_GRACE_SECONDS = 20;

export interface DemoClaim {
  token: string;
  userId: string;
  ttlMs: number;
}

/**
 * The shared demo accounts of the public pilot (D-56). A visitor is signed in by the server to an account nobody has used
 * for DEMO_IDLE_MINUTES, after that account's data is erased, so every visitor starts clean and storage stays bounded to
 * the size of the pool. The passwords are random and unknown: nobody signs in to these accounts with a password.
 */
@Injectable()
export class DemoPoolService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(DemoPoolService.name);
  private timer: NodeJS.Timeout | undefined;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  enabled(): boolean {
    return this.config.get<string>('DEMO_MODE') === 'true';
  }

  private idleMinutes(): number {
    return positiveInt(this.config.get<string>('DEMO_IDLE_MINUTES'), 30);
  }

  /** DEMO_SESSION_MINUTES, when set, wins over DEMO_SESSION_HOURS. Both take whole numbers. */
  private sessionTtlMs(): number {
    const minutes = positiveInt(this.config.get<string>('DEMO_SESSION_MINUTES'), 0);
    return minutes > 0 ? minutes * MINUTE_MS : positiveInt(this.config.get<string>('DEMO_SESSION_HOURS'), 1) * HOUR_MS;
  }

  private awaySeconds(): number {
    return positiveInt(this.config.get<string>('DEMO_AWAY_MINUTES'), 5) * 60;
  }

  /** With DEMO_EMAIL_DOMAIN set, only the demo accounts at that domain belong to the pool. */
  private scope(): Prisma.Sql {
    const domain = this.config.get<string>('DEMO_EMAIL_DOMAIN')?.trim();
    return domain ? Prisma.sql`AND u.email LIKE ${`%@${domain}`}` : Prisma.empty;
  }

  onApplicationBootstrap() {
    if (!this.enabled() || this.config.get<string>('RUN_WORKER_ENABLED') === 'false') return;
    this.timer = setInterval(() => void this.sweep().catch((e) => this.logger.warn(`Demo sweep failed: ${String(e)}`)), SWEEP_MS);
    this.logger.log(`Demo pool on: idle after ${this.idleMinutes()} min`);
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  /** True when nobody has used the account for the idle time. A sign-out ends the session, so the account is free at once. */
  private free(idle: number): Prisma.Sql {
    return Prisma.sql`NOT EXISTS (
      SELECT 1 FROM sessions s
       WHERE s.user_id = u.id AND s.revoked_at IS NULL AND s.expires_at > now()
         AND s.last_seen_at > now() - make_interval(mins => ${idle}::int))`;
  }

  /** The accounts a visitor can choose from: the name before the @ and the email. Busy accounts are left out. */
  async available(): Promise<DemoAccountsResponse> {
    const rows = await this.prisma.$queryRaw<{ slot: string; email: string; free: boolean }[]>`
      SELECT split_part(u.email, '@', 1) AS slot, u.email AS email, ${this.free(this.idleMinutes())} AS free FROM users u
       WHERE u.is_demo AND u.is_active AND u.deleted_at IS NULL ${this.scope()}
       ORDER BY u.email`;
    return { accounts: rows.filter((r) => r.free).map(({ slot, email }) => ({ slot, email })), total: rows.length };
  }

  /**
   * Takes an idle demo account, erases its data and opens a short session on it: the named account, or any when none is
   * named. Answers 409 when the named one is taken or unknown, and 503 when every account is busy.
   */
  async claim(client: { ip?: string; userAgent?: string }, account?: string): Promise<DemoClaim> {
    const idle = this.idleMinutes();
    const ttlMs = this.sessionTtlMs();
    const scope = this.scope();
    const named = account ? Prisma.sql`AND split_part(u.email, '@', 1) = ${account}` : Prisma.empty;
    const claimed = await this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<{ id: string }[]>`
        SELECT u.id::text AS id FROM users u
         WHERE u.is_demo AND u.is_active AND u.deleted_at IS NULL ${scope} ${named}
           AND ${this.free(idle)}
         ORDER BY EXISTS (SELECT 1 FROM sessions s WHERE s.user_id = u.id), random()
         LIMIT 1
         FOR UPDATE OF u SKIP LOCKED`;
      const userId = rows[0]?.id;
      if (!userId) return null;
      await this.erase(tx, userId);
      if (this.config.get<string>('DEMO_SAMPLES') !== 'false') await seedDemoSamples(tx, userId);
      const { token, hash } = issueToken();
      await tx.session.create({
        data: {
          userId,
          tokenHash: hash,
          ip: client.ip?.slice(0, 64) ?? null,
          userAgent: client.userAgent?.slice(0, 300) ?? null,
          expiresAt: new Date(Date.now() + ttlMs),
        },
      });
      return { token, userId, ttlMs };
    });
    if (!claimed && account) {
      throw new ApiError(409, 'demo_taken', 'That demo account was just taken. Choose another one.');
    }
    if (!claimed) {
      throw new ApiError(503, 'demo_busy', 'All demo accounts are in use right now. Try again in a few minutes.');
    }
    return claimed;
  }

  /**
   * The visitor's page is closing or hidden: the session now ends after a short grace (20 seconds when the page closes, so a
   * reload still works; DEMO_AWAY_MINUTES when it is only hidden, such as a switch to another app). The account is free as
   * soon as the session has ended. The shorter of the old and new end time is kept.
   */
  async leave(sessionId: string, reason: DemoLeaveReason): Promise<void> {
    const seconds = reason === 'closing' ? CLOSING_GRACE_SECONDS : this.awaySeconds();
    await this.prisma.$executeRaw`
      UPDATE sessions SET expires_at = LEAST(expires_at, now() + make_interval(secs => ${seconds}::int))
       WHERE id = ${sessionId}::uuid AND revoked_at IS NULL`;
  }

  /** The visitor is back (or still here): the session gets its full length again, counted from when it was opened. */
  async stay(sessionId: string): Promise<void> {
    const seconds = Math.round(this.sessionTtlMs() / 1000);
    await this.prisma.$executeRaw`
      UPDATE sessions SET expires_at = created_at + make_interval(secs => ${seconds}::int)
       WHERE id = ${sessionId}::uuid AND revoked_at IS NULL AND expires_at > now()`;
  }

  /** Erases the data of every idle demo account that holds some, so a left-over session or analysis does not stay stored. */
  async sweep(): Promise<number> {
    const idle = this.idleMinutes();
    const scope = this.scope();
    const rows = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT u.id::text AS id FROM users u
       WHERE u.is_demo ${scope}
         AND ${this.free(idle)}
         AND (EXISTS (SELECT 1 FROM sessions s WHERE s.user_id = u.id)
           OR EXISTS (SELECT 1 FROM business_profiles b WHERE b.user_id = u.id)
           OR EXISTS (SELECT 1 FROM usage_records r WHERE r.user_id = u.id)
           OR EXISTS (SELECT 1 FROM notifications n WHERE n.user_id = u.id)
           OR EXISTS (SELECT 1 FROM support_messages m WHERE m.user_id = u.id))`;
    let erased = 0;
    for (const { id } of rows) {
      const done = await this.prisma.$transaction(async (tx) => {
        const locked = await tx.$queryRaw<{ id: string }[]>`
          SELECT u.id::text AS id FROM users u
           WHERE u.id = ${id}::uuid AND u.is_demo ${scope}
             AND ${this.free(idle)}
           FOR UPDATE OF u SKIP LOCKED`;
        if (locked.length === 0) return false;
        await this.erase(tx, id);
        return true;
      });
      if (done) erased++;
    }
    if (erased > 0) this.logger.log(`Erased the data of ${erased} idle demo account(s)`);
    return erased;
  }

  /** Everything the visitor entered or generated. Plans, open data and the account itself stay. */
  erase(tx: Prisma.TransactionClient, userId: string): Promise<void> {
    return eraseDemoData(tx, userId);
  }
}
