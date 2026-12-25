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
import { CANCELLABLE_REQUEST_STATUSES, OPEN_REQUEST_STATUSES, } from '@where2open/contracts';
import { ApiError } from '../common/api-error.js';
import { Prisma } from '../generated/prisma/client.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { EntitlementService, toPlanSummary } from './entitlement.service.js';
const num = (value) => (value === null ? null : value.toNumber());
export function toRequestView(row) {
    return {
        id: row.id,
        type: row.type,
        planCode: row.requestedPlan.code,
        planName: row.requestedPlan.name,
        billingPeriod: row.billingPeriod,
        organization: row.organization,
        expectedUsage: row.expectedUsage,
        userCount: row.userCount,
        message: row.message,
        requirements: row.requirements,
        status: row.status,
        decisionNote: row.decisionNote,
        agreedPrice: num(row.agreedPrice),
        currency: row.currency,
        createdAt: row.createdAt.toISOString(),
        decidedAt: row.decidedAt?.toISOString() ?? null,
        updatedAt: row.updatedAt.toISOString(),
    };
}
export function toPaymentView(row) {
    return {
        id: row.id,
        requestId: row.requestId,
        amount: row.amount.toNumber(),
        currency: row.currency,
        status: row.status,
        method: row.method,
        reference: row.reference,
        paidAt: row.paidAt?.toISOString() ?? null,
        createdAt: row.createdAt.toISOString(),
    };
}
const PUBLIC_NOTE_EVENTS = new Set(['request_approved', 'request_rejected', 'request_awaiting_payment', 'request_under_review']);
let BillingService = class BillingService {
    prisma;
    entitlements;
    notifications;
    constructor(prisma, entitlements, notifications) {
        this.prisma = prisma;
        this.entitlements = entitlements;
        this.notifications = notifications;
    }
    async listPlans() {
        const plans = await this.prisma.plan.findMany({ orderBy: { sortOrder: 'asc' } });
        return plans.map(toPlanSummary);
    }
    async subscriptionFor(userId) {
        const entitlement = await this.entitlements.entitlementFor(userId);
        const { plan, subscription } = entitlement;
        const usage = await this.entitlements.usage(userId, plan.monthlyAnalysisQuota);
        const rows = await this.prisma.upgradeRequest.findMany({
            where: { userId },
            include: { requestedPlan: true },
            orderBy: { createdAt: 'desc' },
            take: 50,
        });
        const requests = rows.map(toRequestView);
        const lapsedRow = plan.code === 'free'
            ? await this.prisma.subscription.findFirst({
                where: { userId, plan: { code: { not: 'free' } }, status: { in: ['expired', 'suspended'] } },
                include: { plan: true },
                orderBy: { createdAt: 'desc' },
            })
            : null;
        const paid = plan.code !== 'free';
        return {
            plan: toPlanSummary(plan),
            status: lapsedRow ? (lapsedRow.status === 'suspended' ? 'suspended' : 'expired') : 'active',
            startsAt: subscription.startsAt.toISOString(),
            expiresAt: entitlement.expiresAt?.toISOString() ?? null,
            renewalDate: paid && !subscription.cancelAtPeriodEnd ? (entitlement.expiresAt?.toISOString() ?? null) : null,
            billingPeriod: subscription.billingPeriod,
            agreedPrice: num(subscription.agreedPrice),
            currency: subscription.currency,
            paymentStatus: subscription.paymentStatus,
            cancelAtPeriodEnd: subscription.cancelAtPeriodEnd,
            inGrace: entitlement.inGrace,
            graceEndsAt: entitlement.graceEndsAt?.toISOString() ?? null,
            lapsed: lapsedRow
                ? {
                    status: lapsedRow.status,
                    planCode: lapsedRow.plan.code,
                    planName: lapsedRow.plan.name,
                    endedAt: lapsedRow.expiresAt?.toISOString() ?? null,
                }
                : null,
            usage,
            pendingRequest: requests.find((r) => OPEN_REQUEST_STATUSES.includes(r.status)) ?? null,
            requests,
        };
    }
    async createRequest(userId, input) {
        const plan = await this.prisma.plan.findUnique({ where: { code: input.planCode } });
        if (!plan || (!plan.isRequestable && input.type !== 'downgrade')) {
            throw new ApiError(404, 'plan_not_found', 'This plan cannot be requested.');
        }
        const current = await this.entitlements.entitlementFor(userId);
        const sameAsCurrent = current.plan.code === plan.code;
        if (input.type === 'upgrade' && (sameAsCurrent || plan.sortOrder <= current.plan.sortOrder)) {
            throw new ApiError(409, 'already_on_plan', 'You are already on this plan or a higher one.');
        }
        if (input.type === 'downgrade' && plan.sortOrder >= current.plan.sortOrder) {
            throw new ApiError(409, 'not_a_downgrade', 'Choose a smaller plan than your current one.');
        }
        if (input.type === 'renewal') {
            const lapsed = await this.prisma.subscription.findFirst({
                where: { userId, status: { in: ['expired', 'suspended'] }, planId: plan.id },
            });
            if (plan.code === 'free' || (!sameAsCurrent && !lapsed)) {
                throw new ApiError(409, 'nothing_to_renew', 'You can renew the plan you have, or one that has ended.');
            }
        }
        try {
            const row = await this.prisma.upgradeRequest.create({
                data: {
                    userId,
                    requestedPlanId: plan.id,
                    type: input.type,
                    billingPeriod: plan.code === 'business' ? (input.billingPeriod ?? null) : null,
                    organization: input.organization || null,
                    expectedUsage: input.expectedUsage ?? null,
                    userCount: input.userCount ?? null,
                    message: input.message || null,
                    requirements: input.requirements || null,
                },
                include: { requestedPlan: true },
            });
            await this.prisma.subscriptionEvent.create({
                data: {
                    userId,
                    type: 'request_submitted',
                    actorId: userId,
                    data: { plan: plan.code, requestType: input.type, requestId: row.id },
                },
            });
            await this.notifications.create(userId, 'sub_request_submitted', { plan: plan.name, requestId: row.id }, { dedupeKey: `sub-request-submitted:${row.id}` });
            return toRequestView(row);
        }
        catch (e) {
            if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
                throw new ApiError(409, 'request_pending', 'You already have a request waiting for a decision.');
            }
            throw e;
        }
    }
    async cancelRequest(userId, requestId) {
        const result = await this.prisma.upgradeRequest.updateMany({
            where: { id: requestId, userId, status: { in: [...CANCELLABLE_REQUEST_STATUSES] } },
            data: { status: 'cancelled', decidedAt: new Date() },
        });
        if (result.count === 0)
            throw new ApiError(404, 'request_not_found', 'Request not found or it can no longer be cancelled.');
        await this.prisma.subscriptionEvent.create({
            data: { userId, type: 'request_cancelled', actorId: userId, data: { requestId } },
        });
    }
    async requestDetail(userId, requestId) {
        const row = await this.prisma.upgradeRequest.findFirst({
            where: { id: requestId, userId },
            include: { requestedPlan: true },
        });
        if (!row)
            throw new ApiError(404, 'request_not_found', 'Request not found.');
        const events = await this.prisma.subscriptionEvent.findMany({
            where: { userId, data: { path: ['requestId'], equals: requestId } },
            orderBy: { createdAt: 'asc' },
        });
        const timeline = events.map((e) => {
            const data = (e.data ?? {});
            const note = PUBLIC_NOTE_EVENTS.has(e.type) && typeof data.note === 'string' ? data.note : null;
            return { id: e.id, type: e.type, createdAt: e.createdAt.toISOString(), data: note ? { note } : {} };
        });
        const payments = await this.prisma.paymentRecord.findMany({ where: { userId, requestId }, orderBy: { createdAt: 'asc' } });
        return { request: toRequestView(row), timeline, payments: payments.map(toPaymentView) };
    }
    async setNonRenewal(userId, cancel) {
        const { plan, subscription } = await this.entitlements.entitlementFor(userId);
        if (plan.code === 'free' || !subscription.expiresAt) {
            throw new ApiError(409, 'nothing_to_cancel', 'There is no paid subscription to stop renewing.');
        }
        const result = await this.prisma.subscription.updateMany({
            where: { id: subscription.id, status: 'active', cancelAtPeriodEnd: !cancel },
            data: { cancelAtPeriodEnd: cancel },
        });
        if (result.count === 0)
            return;
        await this.prisma.subscriptionEvent.create({
            data: {
                userId,
                subscriptionId: subscription.id,
                type: cancel ? 'non_renewal_requested' : 'non_renewal_withdrawn',
                actorId: userId,
                data: { plan: plan.code, endsAt: subscription.expiresAt.toISOString() },
            },
        });
    }
    async history(userId) {
        const rows = await this.prisma.subscription.findMany({
            where: { userId, plan: { code: { not: 'free' } } },
            include: { plan: true },
            orderBy: { createdAt: 'desc' },
            take: 50,
        });
        return rows.map((s) => ({
            id: s.id,
            planCode: s.plan.code,
            planName: s.plan.name,
            billingPeriod: s.billingPeriod,
            status: s.status,
            startsAt: s.startsAt.toISOString(),
            expiresAt: s.expiresAt?.toISOString() ?? null,
            agreedPrice: num(s.agreedPrice),
            currency: s.currency,
            paymentStatus: s.paymentStatus,
            requestId: s.requestId,
        }));
    }
    async payments(userId) {
        const rows = await this.prisma.paymentRecord.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 50 });
        return rows.map(toPaymentView);
    }
};
BillingService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [PrismaService,
        EntitlementService,
        NotificationsService])
], BillingService);
export { BillingService };
//# sourceMappingURL=billing.service.js.map