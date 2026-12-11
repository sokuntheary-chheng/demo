import { Injectable } from '@nestjs/common';
import type { PlanSummary, UsageSummary } from '@where2open/contracts';
import { ApiError } from '../common/api-error.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { periodOf } from './period.js';

export const ANALYSIS_KIND = 'analysis_run';

type Db = PrismaService | Prisma.TransactionClient;
type PlanRow = Prisma.PlanGetPayload<Record<string, never>>;

export interface Entitlement {
  plan: PlanRow;
  status: 'active' | 'expired';
  expiresAt: Date | null;
}

export function toPlanSummary(plan: PlanRow): PlanSummary {
  return {
    code: plan.code,
    name: plan.name,
    monthlyAnalysisQuota: plan.monthlyAnalysisQuota,
    features: Array.isArray(plan.features) ? (plan.features as string[]) : [],
    requestable: plan.isRequestable,
  };
}

/**
 * The only place that decides what a user may do. The plan always comes from the database, never from the client.
 * Quota is reserved before work starts, committed when it succeeds and released when it fails, so a failed run
 * does not use quota (D-35).
 */
@Injectable()
export class EntitlementService {
  constructor(private readonly prisma: PrismaService) {}

  async entitlementFor(userId: string, db: Db = this.prisma, now = new Date()): Promise<Entitlement> {
    const active = await db.subscription.findFirst({ where: { userId, status: 'active' }, include: { plan: true } });
    if (active && (!active.expiresAt || active.expiresAt > now)) {
      return { plan: active.plan, status: 'active', expiresAt: active.expiresAt };
    }
    let status: 'active' | 'expired' = 'active';
    let lapsedAt: Date | null = null;
    if (active) {
      await db.subscription.updateMany({ where: { id: active.id, status: 'active' }, data: { status: 'expired' } });
      await db.subscriptionEvent.create({
        data: { userId, subscriptionId: active.id, type: 'expired', data: { plan: active.plan.code } },
      });
      status = 'expired';
      lapsedAt = active.expiresAt;
    }
    const free = await db.plan.findUniqueOrThrow({ where: { code: 'free' } });
    await db.subscription.createMany({
      data: [{ userId, planId: free.id, status: 'active' }],
      skipDuplicates: true,
    });
    return { plan: free, status, expiresAt: lapsedAt };
  }

  async usage(userId: string, quota: number | null, db: Db = this.prisma, now = new Date()): Promise<UsageSummary> {
    const period = periodOf(now);
    const used = await db.usageRecord.count({
      where: { userId, kind: ANALYSIS_KIND, periodStart: period.start, status: { in: ['reserved', 'committed'] } },
    });
    return {
      used,
      quota,
      remaining: quota === null ? null : Math.max(0, quota - used),
      periodStart: period.start.toISOString(),
      periodEnd: period.end.toISOString(),
    };
  }

  /** Locks the user row so two parallel requests cannot both take the last unit. */
  async reserve(userId: string, refId?: string): Promise<string> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId}::uuid FOR UPDATE`;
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
    });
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
