import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NotificationType } from '@where2open/contracts';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { DAY_MS, EntitlementService } from './entitlement.service.js';

export const RENEWAL_NOTICE_DAYS = 14;
export const EXPIRY_NOTICE_DAYS = 3;
const EXPIRED_LOOKBACK_DAYS = 30;
const INTERVAL_MS = 60 * 60 * 1000;

export interface LifecycleResult {
  renewalApproaching: number;
  expiringSoon: number;
  grace: number;
  expired: number;
}

/**
 * Hourly job for paid subscriptions: reminds before the end date, expires lapsed plans even if the user never
 * returns, and tells the user. Each notice is sent once per subscription and end date (dedupe key).
 */
@Injectable()
export class SubscriptionLifecycleService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly log = new Logger(SubscriptionLifecycleService.name);
  private timer: NodeJS.Timeout | null = null;
  private firstRun: NodeJS.Timeout | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly entitlements: EntitlementService,
    private readonly notifications: NotificationsService,
    private readonly config: ConfigService,
  ) {}

  onApplicationBootstrap(): void {
    if (this.config.get<string>('SUBSCRIPTION_JOBS_ENABLED') === 'false') return;
    if (this.config.get<string>('RUN_WORKER_ENABLED') === 'false') return;
    this.timer = setInterval(() => void this.runOnce().catch((e) => this.log.error(String(e))), INTERVAL_MS);
    this.timer.unref();
    this.firstRun = setTimeout(() => void this.runOnce().catch((e) => this.log.error(String(e))), 30_000);
    this.firstRun.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
    if (this.firstRun) clearTimeout(this.firstRun);
  }

  private async notify(userId: string, type: NotificationType, key: string, data: Record<string, unknown>) {
    await this.notifications.create(userId, type, data, { dedupeKey: `${type}:${key}` });
  }

  async runOnce(now = new Date()): Promise<LifecycleResult> {
    const result: LifecycleResult = { renewalApproaching: 0, expiringSoon: 0, grace: 0, expired: 0 };
    const paid = { plan: { code: { not: 'free' } } };

    const upcoming = await this.prisma.subscription.findMany({
      where: {
        ...paid,
        status: 'active',
        expiresAt: { gt: now, lte: new Date(now.getTime() + RENEWAL_NOTICE_DAYS * DAY_MS) },
      },
      include: { plan: true },
    });
    for (const s of upcoming) {
      const end = s.expiresAt as Date;
      const data = {
        plan: s.plan.name,
        date: end.toISOString(),
        ...(s.agreedPrice !== null ? { amount: s.agreedPrice.toNumber(), currency: s.currency } : {}),
      };
      const key = `${s.id}:${end.toISOString()}`;
      if (end.getTime() - now.getTime() <= EXPIRY_NOTICE_DAYS * DAY_MS) {
        await this.notify(s.userId, 'sub_expiring_soon', key, data);
        result.expiringSoon++;
      } else if (!s.cancelAtPeriodEnd) {
        await this.notify(s.userId, 'sub_renewal_approaching', key, data);
        result.renewalApproaching++;
      }
    }

    const lapsed = await this.prisma.subscription.findMany({
      where: { ...paid, status: 'active', expiresAt: { lte: now } },
      include: { plan: true },
    });
    for (const s of lapsed) {
      const end = s.expiresAt as Date;
      const graceEnd = new Date(end.getTime() + s.graceDays * DAY_MS);
      if (graceEnd > now) {
        await this.notify(s.userId, 'sub_grace', `${s.id}:${end.toISOString()}`, {
          plan: s.plan.name,
          date: graceEnd.toISOString(),
        });
        result.grace++;
      } else {
        await this.entitlements.entitlementFor(s.userId, this.prisma, now);
      }
    }

    const expired = await this.prisma.subscription.findMany({
      where: {
        ...paid,
        status: 'expired',
        expiresAt: { lte: now, gt: new Date(now.getTime() - EXPIRED_LOOKBACK_DAYS * DAY_MS) },
      },
      include: { plan: true },
    });
    for (const s of expired) {
      await this.notify(s.userId, 'sub_expired', s.id, { plan: s.plan.name });
      result.expired++;
    }
    return result;
  }
}
