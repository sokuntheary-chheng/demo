import { Injectable } from '@nestjs/common';
import { DEFAULT_MAX_COMPARE, usageState, yearlyPricing, type PlanSummary, type UsageSummary } from '@where2open/contracts';
import { ApiError } from '../common/api-error.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { periodOf } from './period.js';

export const ANALYSIS_KIND = 'analysis_run';
export const DAY_MS = 24 * 60 * 60 * 1000;

/** A shared demo account never gets more analyses than this, whatever plan it sits on (D-56). Its data is erased between visitors. */
export const DEMO_RUN_LIMIT = 10;

type Db = PrismaService | Prisma.TransactionClient;
type PlanRow = Prisma.PlanGetPayload<Record<string, never>>;
type SubscriptionRow = Prisma.SubscriptionGetPayload<Record<string, never>>;

export interface Entitlement {
  plan: PlanRow;
  subscription: SubscriptionRow;
  status: 'active' | 'expired';
  expiresAt: Date | null;
  inGrace: boolean;
  graceEndsAt: Date | null;
}

type ActiveRow = Prisma.SubscriptionGetPayload<{ include: { plan: true; user: { select: { isDemo: true } } } }>;

function withDemoCap({ user, ...row }: ActiveRow) {
  if (!user.isDemo) return row;
  const quota = row.plan.monthlyAnalysisQuota;
  const monthlyAnalysisQuota = quota === null ? DEMO_RUN_LIMIT : Math.min(quota, DEMO_RUN_LIMIT);
  return { ...row, plan: { ...row.plan, monthlyAnalysisQuota } };
}

export function toPlanSummary(plan: PlanRow): PlanSummary {
  const monthlyPrice = plan.monthlyPrice === null ? null : plan.monthlyPrice.toNumber();
  const yearlyPrice = plan.yearlyPrice === null ? null : plan.yearlyPrice.toNumber();
  return {
    code: plan.code,
    name: plan.name,
    description: plan.description,
    monthlyAnalysisQuota: plan.monthlyAnalysisQuota,
    maxCompareSites: plan.maxCompareSites,
    compareLimit: plan.maxCompareSites ?? DEFAULT_MAX_COMPARE,
    monthlyPrice,
    yearlyPrice,
    currency: plan.currency,
    customPricing: plan.customPricing,
    yearly: yearlyPricing(monthlyPrice, yearlyPrice),
    graceDays: plan.graceDays,
    features: Array.isArray(plan.features) ? (plan.features as string[]) : [],
    requestable: plan.isRequestable,
  };
}

/**
 * The only place that decides what a user may do. The plan always comes from the database, never from the client.
 * Quota is reserved before work starts, committed when it succeeds and released when it fails, so a failed run
 * does not use quota (D-35). A paid plan stays in force through its grace days after the end date.
 */
@Injectable()
export class EntitlementService {
  constructor(private readonly prisma: PrismaService) {}

  async entitlementFor(userId: string, db: Db = this.prisma, now = new Date()): Promise<Entitlement> {
    const found = await db.subscription.findFirst({
      where: { userId, status: 'active' },
      include: { plan: true, user: { select: { isDemo: true } } },
    });
    const active = found && withDemoCap(found);
    if (active) {
      const { plan, ...subscription } = active;
      if (!active.expiresAt || active.expiresAt > now) {
        return { plan, subscription, status: 'active', expiresAt: active.expiresAt, inGrace: false, graceEndsAt: null };
      }
      const graceEndsAt = new Date(active.expiresAt.getTime() + active.graceDays * DAY_MS);
      if (graceEndsAt > now) {
        return { plan, subscription, status: 'active', expiresAt: active.expiresAt, inGrace: true, graceEndsAt };
      }
      await db.subscription.updateMany({ where: { id: active.id, status: 'active' }, data: { status: 'expired' } });
      await db.subscriptionEvent.create({
        data: { userId, subscriptionId: active.id, type: 'expired', data: { plan: plan.code } },
      });
    }
    const free = await db.plan.findUniqueOrThrow({ where: { code: 'free' } });
    await db.subscription.createMany({ data: [{ userId, planId: free.id, status: 'active' }], skipDuplicates: true });
    const subscription = await db.subscription.findFirstOrThrow({ where: { userId, status: 'active' } });
    return {
      plan: free,
      subscription,
      status: active ? 'expired' : 'active',
      expiresAt: active?.expiresAt ?? null,
      inGrace: false,
      graceEndsAt: null,
    };
  }

  /** Refuses a comparison with more sites than the user's plan allows. */
  async assertCompareLimit(userId: string, count: number): Promise<void> {
    const { plan } = await this.entitlementFor(userId);
    const limit = plan.maxCompareSites ?? DEFAULT_MAX_COMPARE;
    if (count > limit) {
      throw new ApiError(403, 'compare_limit', `Your plan compares up to ${limit} sites at a time.`, { limit, plan: plan.code });
    }
  }

  async usage(userId: string, quota: number | null, db: Db = this.prisma, now = new Date()): Promise<UsageSummary> {
    const period = periodOf(now);
    const used = await db.usageRecord.count({
      where: {
        userId,
        kind: ANALYSIS_KIND,
        createdAt: { gte: period.start, lt: period.end },
        status: { in: ['reserved', 'committed'] },
      },
    });
    return {
      used,
      quota,
      remaining: quota === null ? null : Math.max(0, quota - used),
      percent: quota === null ? null : quota <= 0 ? 100 : Math.min(100, Math.round((used / quota) * 100)),
      state: usageState(used, quota),
      periodStart: period.start.toISOString(),
      periodEnd: period.end.toISOString(),
    };
  }

  /** Locks the user row so two parallel requests cannot both take the last unit. */
  async reserve(userId: string, refId?: string, within?: Prisma.TransactionClient): Promise<string> {
    const take = async (tx: Prisma.TransactionClient): Promise<string> => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId}::uuid FOR UPDATE`;
      if (refId) {
        const existing = await tx.usageRecord.findFirst({
          where: { userId, kind: ANALYSIS_KIND, refId, status: { in: ['reserved', 'committed'] } },
          select: { id: true },
        });
        if (existing) return existing.id;
      }
      const now = new Date();
      const entitlement = await this.entitlementFor(userId, tx, now);
      const quota = entitlement.plan.monthlyAnalysisQuota;
      const usage = await this.usage(userId, quota, tx, now);
      if (quota !== null && usage.used >= quota) {
        throw new ApiError(403, 'quota_exceeded', 'You have used all analyses in your plan for this month.', {
          used: usage.used,
          quota,
          periodEnd: usage.periodEnd,
          plan: entitlement.plan.code,
        });
      }
      const record = await tx.usageRecord.create({
        data: { userId, kind: ANALYSIS_KIND, periodStart: periodOf(now).start, refId: refId ?? null },
        select: { id: true },
      });
      return record.id;
    };
    return within ? take(within) : this.prisma.$transaction(take);
  }

  async commit(usageId: string): Promise<boolean> {
    const result = await this.prisma.usageRecord.updateMany({
      where: { id: usageId, status: 'reserved' },
      data: { status: 'committed', settledAt: new Date() },
    });
    return result.count === 1;
  }

  async release(usageId: string): Promise<boolean> {
    const result = await this.prisma.usageRecord.updateMany({
      where: { id: usageId, status: 'reserved' },
      data: { status: 'released', settledAt: new Date() },
    });
    return result.count === 1;
  }
}
