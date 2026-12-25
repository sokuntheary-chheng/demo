var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var SubscriptionLifecycleService_1;
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { DAY_MS, EntitlementService } from './entitlement.service.js';
export const RENEWAL_NOTICE_DAYS = 14;
export const EXPIRY_NOTICE_DAYS = 3;
const EXPIRED_LOOKBACK_DAYS = 30;
const INTERVAL_MS = 60 * 60 * 1000;
let SubscriptionLifecycleService = SubscriptionLifecycleService_1 = class SubscriptionLifecycleService {
    prisma;
    entitlements;
    notifications;
    config;
    log = new Logger(SubscriptionLifecycleService_1.name);
    timer = null;
    constructor(prisma, entitlements, notifications, config) {
        this.prisma = prisma;
        this.entitlements = entitlements;
        this.notifications = notifications;
        this.config = config;
    }
    onApplicationBootstrap() {
        if (this.config.get('SUBSCRIPTION_JOBS_ENABLED') === 'false')
            return;
        if (this.config.get('RUN_WORKER_ENABLED') === 'false')
            return;
        this.timer = setInterval(() => void this.runOnce().catch((e) => this.log.error(String(e))), INTERVAL_MS);
        this.timer.unref();
        setTimeout(() => void this.runOnce().catch((e) => this.log.error(String(e))), 30_000).unref();
    }
    onModuleDestroy() {
        if (this.timer)
            clearInterval(this.timer);
    }
    async notify(userId, type, key, data) {
        await this.notifications.create(userId, type, data, { dedupeKey: `${type}:${key}` });
    }
    async runOnce(now = new Date()) {
        const result = { renewalApproaching: 0, expiringSoon: 0, grace: 0, expired: 0 };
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
            const end = s.expiresAt;
            const data = {
                plan: s.plan.name,
                date: end.toISOString(),
                ...(s.agreedPrice !== null ? { amount: s.agreedPrice.toNumber(), currency: s.currency } : {}),
            };
            const key = `${s.id}:${end.toISOString()}`;
            if (end.getTime() - now.getTime() <= EXPIRY_NOTICE_DAYS * DAY_MS) {
                await this.notify(s.userId, 'sub_expiring_soon', key, data);
                result.expiringSoon++;
            }
            else if (!s.cancelAtPeriodEnd) {
                await this.notify(s.userId, 'sub_renewal_approaching', key, data);
                result.renewalApproaching++;
            }
        }
        const lapsed = await this.prisma.subscription.findMany({
            where: { ...paid, status: 'active', expiresAt: { lte: now } },
            include: { plan: true },
        });
        for (const s of lapsed) {
            const end = s.expiresAt;
            const graceEnd = new Date(end.getTime() + s.graceDays * DAY_MS);
            if (graceEnd > now) {
                await this.notify(s.userId, 'sub_grace', `${s.id}:${end.toISOString()}`, {
                    plan: s.plan.name,
                    date: graceEnd.toISOString(),
                });
                result.grace++;
            }
            else {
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
};
SubscriptionLifecycleService = SubscriptionLifecycleService_1 = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [PrismaService,
        EntitlementService,
        NotificationsService,
        ConfigService])
], SubscriptionLifecycleService);
export { SubscriptionLifecycleService };
//# sourceMappingURL=subscription-lifecycle.service.js.map