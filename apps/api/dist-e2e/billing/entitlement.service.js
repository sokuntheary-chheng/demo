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
import { DEFAULT_MAX_COMPARE, usageState, yearlyPricing } from '@where2open/contracts';
import { ApiError } from '../common/api-error.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { periodOf } from './period.js';
export const ANALYSIS_KIND = 'analysis_run';
export const DAY_MS = 24 * 60 * 60 * 1000;
export const DEMO_RUN_LIMIT = 10;
function withDemoCap({ user, ...row }) {
    if (!user.isDemo)
        return row;
    const quota = row.plan.monthlyAnalysisQuota;
    const monthlyAnalysisQuota = quota === null ? DEMO_RUN_LIMIT : Math.min(quota, DEMO_RUN_LIMIT);
    return { ...row, plan: { ...row.plan, monthlyAnalysisQuota } };
}
export function toPlanSummary(plan) {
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
        features: Array.isArray(plan.features) ? plan.features : [],
        requestable: plan.isRequestable,
    };
}
let EntitlementService = class EntitlementService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async entitlementFor(userId, db = this.prisma, now = new Date()) {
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
    async assertCompareLimit(userId, count) {
        const { plan } = await this.entitlementFor(userId);
        const limit = plan.maxCompareSites ?? DEFAULT_MAX_COMPARE;
        if (count > limit) {
            throw new ApiError(403, 'compare_limit', `Your plan compares up to ${limit} sites at a time.`, { limit, plan: plan.code });
        }
    }
    async usage(userId, quota, db = this.prisma, now = new Date()) {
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
    async reserve(userId, refId) {
        return this.prisma.$transaction(async (tx) => {
            await tx.$queryRaw `SELECT id FROM users WHERE id = ${userId}::uuid FOR UPDATE`;
            if (refId) {
                const existing = await tx.usageRecord.findFirst({
                    where: { userId, kind: ANALYSIS_KIND, refId, status: { in: ['reserved', 'committed'] } },
                    select: { id: true },
                });
                if (existing)
                    return existing.id;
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
        });
    }
    async commit(usageId) {
        const result = await this.prisma.usageRecord.updateMany({
            where: { id: usageId, status: 'reserved' },
            data: { status: 'committed', settledAt: new Date() },
        });
        return result.count === 1;
    }
    async release(usageId) {
        const result = await this.prisma.usageRecord.updateMany({
            where: { id: usageId, status: 'reserved' },
            data: { status: 'released', settledAt: new Date() },
        });
        return result.count === 1;
    }
};
EntitlementService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [PrismaService])
], EntitlementService);
export { EntitlementService };
//# sourceMappingURL=entitlement.service.js.map