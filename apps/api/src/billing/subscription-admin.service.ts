import { Injectable } from '@nestjs/common';
import type {
  AdminUpgradeRequestView,
  NotificationType,
  PaymentView,
  RequestStatus,
  SubscriptionState,
} from '@where2open/contracts';
import { ApiError } from '../common/api-error.js';
import { AuditService, type AuditActor } from '../audit/audit.service.js';
import { Prisma } from '../generated/prisma/client.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { toPaymentView, toRequestView } from './billing.service.js';
import { DAY_MS, EntitlementService, toPlanSummary } from './entitlement.service.js';

const MAX_TERM_DAYS = 800;
const OPEN_FOR_REVIEW: RequestStatus[] = ['pending', 'under_review', 'awaiting_payment'];
const OPEN_FOR_DECISION: RequestStatus[] = ['pending', 'under_review', 'awaiting_payment', 'approved'];

export interface RequestListQuery {
  status?: RequestStatus | 'all';
  type?: string;
  plan?: string;
  q?: string;
  assigned?: 'me' | 'none';
  sort: 'newest' | 'oldest';
  page: number;
  pageSize: number;
}

export interface SubscriptionListQuery {
  status?: SubscriptionState;
  plan?: string;
  period?: 'monthly' | 'yearly';
  expiringInDays?: number;
  q?: string;
  page: number;
  pageSize: number;
}

type RequestWithUser = Prisma.UpgradeRequestGetPayload<{
  include: { requestedPlan: true; user: { select: { id: true; email: true; fullName: true } } };
}>;

@Injectable()
export class SubscriptionAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly entitlements: EntitlementService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
  ) {}

  private assertTerm(expiresAt: Date, now = new Date()) {
    if (expiresAt <= now) throw new ApiError(422, 'validation_failed', 'The end date must be in the future.');
    if (expiresAt.getTime() - now.getTime() > MAX_TERM_DAYS * DAY_MS) {
      throw new ApiError(422, 'validation_failed', 'The end date is too far away.');
    }
  }

  private async toAdminView(row: RequestWithUser): Promise<AdminUpgradeRequestView> {
    const [current, payments, assignee] = await Promise.all([
      this.entitlements.entitlementFor(row.userId),
      this.prisma.paymentRecord.findMany({ where: { requestId: row.id }, orderBy: { createdAt: 'asc' } }),
      row.assignedToId
        ? this.prisma.user.findUnique({ where: { id: row.assignedToId }, select: { id: true, fullName: true } })
        : null,
    ]);
    return {
      ...toRequestView(row),
      user: row.user,
      currentPlanCode: current.plan.code,
      assignedTo: assignee,
      internalNote: row.internalNote,
      payments: payments.map(toPaymentView),
    };
  }

  async listRequests(admin: AuditActor, query: RequestListQuery) {
    const where: Prisma.UpgradeRequestWhereInput = {
      ...(query.status && query.status !== 'all' ? { status: query.status } : {}),
      ...(query.type ? { type: query.type as never } : {}),
      ...(query.plan ? { requestedPlan: { code: query.plan } } : {}),
      ...(query.assigned === 'me' ? { assignedToId: admin.id } : {}),
      ...(query.assigned === 'none' ? { assignedToId: null } : {}),
      ...(query.q
        ? {
            OR: [
              { organization: { contains: query.q, mode: 'insensitive' } },
              { user: { email: { contains: query.q, mode: 'insensitive' } } },
              { user: { fullName: { contains: query.q, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };
    const [total, rows] = await Promise.all([
      this.prisma.upgradeRequest.count({ where }),
      this.prisma.upgradeRequest.findMany({
        where,
        include: { requestedPlan: true, user: { select: { id: true, email: true, fullName: true } } },
        orderBy: { createdAt: query.sort === 'oldest' ? 'asc' : 'desc' },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
    ]);
    const items = await Promise.all(rows.map((r) => this.toAdminView(r)));
    return { items, total, page: query.page, pageSize: query.pageSize };
  }

  async getRequest(id: string): Promise<AdminUpgradeRequestView> {
    const row = await this.prisma.upgradeRequest.findUnique({
      where: { id },
      include: { requestedPlan: true, user: { select: { id: true, email: true, fullName: true } } },
    });
    if (!row) throw new ApiError(404, 'request_not_found', 'Request not found.');
    return this.toAdminView(row);
  }

  private async notify(userId: string, type: NotificationType, requestId: string, data: Record<string, unknown> = {}) {
    await this.notifications.create(userId, type, { requestId, ...data }, { dedupeKey: `${type}:${requestId}` });
  }

  async review(
    admin: AuditActor,
    id: string,
    input: {
      status: 'under_review' | 'awaiting_payment';
      assignToMe?: boolean;
      internalNote?: string;
      note?: string;
      agreedPrice?: number;
      currency?: string;
      billingPeriod?: 'monthly' | 'yearly';
    },
  ): Promise<void> {
    const request = await this.prisma.upgradeRequest.findUnique({ where: { id } });
    if (!request) throw new ApiError(404, 'request_not_found', 'Request not found.');
    const allowed: RequestStatus[] = input.status === 'under_review' ? ['pending'] : OPEN_FOR_REVIEW;
    const claimed = await this.prisma.upgradeRequest.updateMany({
      where: { id, status: { in: allowed } },
      data: {
        status: input.status,
        ...(input.assignToMe ? { assignedToId: admin.id } : {}),
        ...(input.internalNote !== undefined ? { internalNote: input.internalNote || null } : {}),
        ...(input.note !== undefined ? { decisionNote: input.note || null } : {}),
        ...(input.agreedPrice !== undefined ? { agreedPrice: input.agreedPrice } : {}),
        ...(input.currency ? { currency: input.currency } : {}),
        ...(input.billingPeriod ? { billingPeriod: input.billingPeriod } : {}),
      },
    });
    if (claimed.count !== 1) throw new ApiError(409, 'invalid_transition', 'This request cannot move to that status now.');
    const type = input.status === 'under_review' ? 'request_under_review' : 'request_awaiting_payment';
    await this.prisma.subscriptionEvent.create({
      data: { userId: request.userId, type, actorId: admin.id, data: { requestId: id, note: input.note ?? null } },
    });
    await this.notify(
      request.userId,
      input.status === 'under_review' ? 'sub_request_under_review' : 'sub_request_awaiting_payment',
      id,
    );
    await this.audit.record(admin, { action: `request.${input.status}`, targetType: 'upgrade_request', targetId: id });
  }

  /** Approving agrees the terms. It does not activate anything: activation needs a verified payment or a recorded waiver. */
  async approve(
    admin: AuditActor,
    id: string,
    input: { note?: string; agreedPrice?: number; currency?: string; billingPeriod?: 'monthly' | 'yearly' },
  ): Promise<void> {
    const request = await this.prisma.upgradeRequest.findUnique({ where: { id }, include: { requestedPlan: true } });
    if (!request) throw new ApiError(404, 'request_not_found', 'Request not found.');
    const plan = request.requestedPlan;
    const period = input.billingPeriod ?? request.billingPeriod;
    let price: number | null = input.agreedPrice ?? request.agreedPrice?.toNumber() ?? null;
    let currency = input.currency ?? request.currency ?? plan.currency;
    if (plan.code === 'free') {
      price = null;
      currency = null;
    } else {
      if (!period && plan.code === 'business') throw new ApiError(422, 'validation_failed', 'Choose the billing period.');
      if (price === null && plan.code === 'business') {
        const listed = period === 'yearly' ? plan.yearlyPrice : plan.monthlyPrice;
        price = listed === null ? null : listed.toNumber();
      }
      if (price === null) {
        throw new ApiError(422, 'price_required', 'Enter the agreed price. No list price is configured for this plan.');
      }
      if (!currency) throw new ApiError(422, 'validation_failed', 'Choose the currency.');
    }
    const claimed = await this.prisma.upgradeRequest.updateMany({
      where: { id, status: { in: OPEN_FOR_REVIEW } },
      data: {
        status: 'approved',
        decidedById: admin.id,
        decidedAt: new Date(),
        decisionNote: input.note || null,
        agreedPrice: price,
        currency,
        billingPeriod: plan.code === 'business' ? period : null,
      },
    });
    if (claimed.count !== 1) throw new ApiError(409, 'request_not_open', 'This request was already decided.');
    await this.prisma.subscriptionEvent.create({
      data: {
        userId: request.userId,
        type: 'request_approved',
        actorId: admin.id,
        data: { requestId: id, plan: plan.code, price, currency, billingPeriod: period ?? null, note: input.note ?? null },
      },
    });
    await this.notify(request.userId, 'sub_request_approved', id, { plan: plan.name });
    await this.audit.record(admin, {
      action: 'upgrade.approved',
      targetType: 'upgrade_request',
      targetId: id,
      details: { price, currency },
    });
  }

  async reject(admin: AuditActor, id: string, note: string): Promise<void> {
    const request = await this.prisma.upgradeRequest.findUnique({ where: { id } });
    if (!request) throw new ApiError(404, 'request_not_found', 'Request not found.');
    const claimed = await this.prisma.upgradeRequest.updateMany({
      where: { id, status: { in: OPEN_FOR_DECISION } },
      data: { status: 'rejected', decidedById: admin.id, decidedAt: new Date(), decisionNote: note },
    });
    if (claimed.count !== 1) throw new ApiError(409, 'request_not_open', 'This request was already decided.');
    await this.prisma.subscriptionEvent.create({
      data: { userId: request.userId, type: 'request_rejected', actorId: admin.id, data: { requestId: id, note } },
    });
    await this.notify(request.userId, 'sub_request_rejected', id);
    await this.audit.record(admin, { action: 'upgrade.rejected', targetType: 'upgrade_request', targetId: id });
  }

  async recordPayment(
    admin: AuditActor,
    input: { requestId: string; amount: number; currency: string; method: string; reference?: string; paidAt?: Date; note?: string },
  ): Promise<PaymentView> {
    const request = await this.prisma.upgradeRequest.findUnique({ where: { id: input.requestId } });
    if (!request || !OPEN_FOR_DECISION.includes(request.status)) {
      throw new ApiError(409, 'request_not_open', 'Payments can only be recorded against an open request.');
    }
    const row = await this.prisma.paymentRecord.create({
      data: {
        userId: request.userId,
        requestId: request.id,
        amount: input.amount,
        currency: input.currency,
        method: input.method,
        reference: input.reference || null,
        paidAt: input.paidAt ?? null,
        note: input.note || null,
        status: 'awaiting_verification',
        recordedById: admin.id,
      },
    });
    await this.prisma.subscriptionEvent.create({
      data: { userId: request.userId, type: 'payment_recorded', actorId: admin.id, data: { requestId: request.id, paymentId: row.id } },
    });
    await this.notifications.create(
      request.userId,
      'sub_payment_awaiting_verification',
      { requestId: request.id },
      { dedupeKey: `sub_payment_awaiting_verification:${row.id}` },
    );
    await this.audit.record(admin, {
      action: 'payment.recorded',
      targetType: 'payment',
      targetId: row.id,
      details: { currency: input.currency, method: input.method },
    });
    return toPaymentView(row);
  }

  /**
   * The person who recorded a payment cannot verify it. A super admin may, only with a written reason, and the
   * audit log marks it as a self-verification.
   */
  async verifyPayment(
    admin: AuditActor & { role: string },
    paymentId: string,
    outcome: 'paid' | 'failed',
    note?: string,
  ): Promise<void> {
    const payment = await this.prisma.paymentRecord.findUnique({ where: { id: paymentId } });
    if (!payment) throw new ApiError(404, 'payment_not_found', 'Payment not found.');
    const own = payment.recordedById === admin.id;
    if (own && admin.role !== 'super_admin') {
      throw new ApiError(403, 'separate_verifier', 'Another admin must verify a payment you recorded.');
    }
    if (own && !note) throw new ApiError(422, 'validation_failed', 'Explain why you are verifying your own payment.');
    const claimed = await this.prisma.paymentRecord.updateMany({
      where: { id: paymentId, status: 'awaiting_verification' },
      data: {
        status: outcome,
        verifiedById: admin.id,
        verifiedAt: new Date(),
        paidAt: payment.paidAt ?? (outcome === 'paid' ? new Date() : null),
        ...(note ? { note } : {}),
      },
    });
    if (claimed.count !== 1) throw new ApiError(409, 'payment_not_pending', 'This payment was already verified.');
    await this.prisma.subscriptionEvent.create({
      data: {
        userId: payment.userId,
        type: outcome === 'paid' ? 'payment_verified' : 'payment_failed',
        actorId: admin.id,
        data: { requestId: payment.requestId, paymentId },
      },
    });
    if (outcome === 'paid') {
      await this.notifications.create(
        payment.userId,
        'sub_payment_verified',
        { requestId: payment.requestId },
        { dedupeKey: `sub_payment_verified:${paymentId}` },
      );
    }
    await this.audit.record(admin, {
      action: `payment.${outcome}`,
      targetType: 'payment',
      targetId: paymentId,
      details: { selfVerified: own },
    });
  }

  /**
   * Turns an approved request into the user's subscription. The price, currency and period are copied onto the
   * subscription, so a later change to the plan's list price never alters what this customer agreed.
   */
  async activate(
    admin: AuditActor,
    id: string,
    input: { expiresAt?: Date; waivePayment?: boolean; note?: string },
  ): Promise<void> {
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      const request = await tx.upgradeRequest.findUnique({ where: { id }, include: { requestedPlan: true } });
      if (!request) throw new ApiError(404, 'request_not_found', 'Request not found.');
      const plan = request.requestedPlan;
      const free = plan.code === 'free';
      if (!free) {
        if (!input.expiresAt) throw new ApiError(422, 'validation_failed', 'Enter the subscription end date.');
        this.assertTerm(input.expiresAt, now);
      }
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${request.userId}::uuid FOR UPDATE`;
      const claimed = await tx.upgradeRequest.updateMany({
        where: { id, status: 'approved' },
        data: { status: 'activated' },
      });
      if (claimed.count !== 1) throw new ApiError(409, 'request_not_approved', 'Only an approved request can be activated.');
      const paid = await tx.paymentRecord.findMany({ where: { requestId: id, status: 'paid' } });
      const needsPayment = !free && (request.agreedPrice?.toNumber() ?? 0) > 0;
      if (needsPayment && paid.length === 0) {
        if (!input.waivePayment) {
          throw new ApiError(409, 'payment_required', 'Verify a payment first, or activate with a recorded waiver.');
        }
        if (!input.note) throw new ApiError(422, 'validation_failed', 'Explain why the payment is waived.');
      }
      const previous = await tx.subscription.findFirst({ where: { userId: request.userId, status: 'active' } });
      await tx.subscription.updateMany({
        where: { userId: request.userId, status: 'active' },
        data: { status: request.type === 'renewal' ? 'expired' : 'cancelled' },
      });
      const subscription = await tx.subscription.create({
        data: {
          userId: request.userId,
          planId: plan.id,
          status: 'active',
          startsAt: now,
          expiresAt: free ? null : (input.expiresAt as Date),
          billingPeriod: request.billingPeriod,
          agreedPrice: request.agreedPrice,
          currency: request.currency,
          paymentStatus: free ? 'not_applicable' : paid.length > 0 ? 'paid' : 'not_applicable',
          graceDays: plan.graceDays,
          activatedById: admin.id,
          activatedAt: now,
          requestId: id,
        },
      });
      await tx.paymentRecord.updateMany({ where: { requestId: id }, data: { subscriptionId: subscription.id } });
      await tx.subscriptionEvent.create({
        data: {
          userId: request.userId,
          subscriptionId: subscription.id,
          type: 'activated',
          actorId: admin.id,
          data: {
            requestId: id,
            plan: plan.code,
            previousSubscriptionId: previous?.id ?? null,
            expiresAt: input.expiresAt?.toISOString() ?? null,
            paymentWaived: needsPayment && paid.length === 0,
            note: input.note ?? null,
          },
        },
      });
    });
    const request = await this.prisma.upgradeRequest.findUniqueOrThrow({ where: { id }, include: { requestedPlan: true } });
    await this.notify(request.userId, 'sub_activated', id, { plan: request.requestedPlan.name });
    await this.audit.record(admin, {
      action: 'subscription.activated',
      targetType: 'upgrade_request',
      targetId: id,
      details: { waived: Boolean(input.waivePayment) },
    });
  }

  async listSubscriptions(query: SubscriptionListQuery) {
    const now = new Date();
    const where: Prisma.SubscriptionWhereInput = {
      plan: { code: query.plan ?? { not: 'free' } },
      ...(query.status ? { status: query.status } : {}),
      ...(query.period ? { billingPeriod: query.period } : {}),
      ...(query.expiringInDays
        ? { status: 'active', expiresAt: { gt: now, lte: new Date(now.getTime() + query.expiringInDays * DAY_MS) } }
        : {}),
      ...(query.q
        ? {
            user: {
              OR: [
                { email: { contains: query.q, mode: 'insensitive' } },
                { fullName: { contains: query.q, mode: 'insensitive' } },
              ],
            },
          }
        : {}),
    };
    const [total, rows] = await Promise.all([
      this.prisma.subscription.count({ where }),
      this.prisma.subscription.findMany({
        where,
        include: { plan: true, user: { select: { id: true, email: true, fullName: true } } },
        orderBy: { createdAt: 'desc' },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
    ]);
    return {
      total,
      page: query.page,
      pageSize: query.pageSize,
      items: rows.map((s) => ({
        id: s.id,
        user: s.user,
        planCode: s.plan.code,
        planName: s.plan.name,
        status: s.status,
        billingPeriod: s.billingPeriod,
        startsAt: s.startsAt.toISOString(),
        expiresAt: s.expiresAt?.toISOString() ?? null,
        agreedPrice: s.agreedPrice?.toNumber() ?? null,
        currency: s.currency,
        paymentStatus: s.paymentStatus,
        cancelAtPeriodEnd: s.cancelAtPeriodEnd,
      })),
    };
  }

  async subscriptionEvents(subscriptionId: string) {
    const rows = await this.prisma.subscriptionEvent.findMany({
      where: { subscriptionId },
      orderBy: { createdAt: 'asc' },
      take: 200,
    });
    return rows.map((e) => ({ id: e.id, type: e.type, actorId: e.actorId, createdAt: e.createdAt.toISOString(), data: e.data }));
  }

  async overview() {
    const now = new Date();
    const soon = new Date(now.getTime() + 14 * DAY_MS);
    const activeWhere = (code: string) => ({ status: 'active' as const, plan: { code } });
    const [free, business, enterprise, monthly, yearly, pending, awaitingPayment, expiring] = await Promise.all([
      this.prisma.subscription.count({ where: activeWhere('free') }),
      this.prisma.subscription.count({ where: activeWhere('business') }),
      this.prisma.subscription.count({ where: activeWhere('enterprise') }),
      this.prisma.subscription.count({ where: { status: 'active', billingPeriod: 'monthly' } }),
      this.prisma.subscription.count({ where: { status: 'active', billingPeriod: 'yearly' } }),
      this.prisma.upgradeRequest.count({ where: { status: { in: ['pending', 'under_review'] } } }),
      this.prisma.upgradeRequest.count({ where: { status: 'awaiting_payment' } }),
      this.prisma.subscription.count({
        where: { status: 'active', plan: { code: { not: 'free' } }, expiresAt: { gt: now, lte: soon } },
      }),
    ]);
    return {
      activePaid: business + enterprise,
      free,
      business,
      enterprise,
      monthly,
      yearly,
      pendingRequests: pending,
      awaitingPayment,
      expiringSoon: expiring,
    };
  }

  /** Suspend and expire drop the user back to the Free plan at once. Extend and reactivate keep the same subscription. */
  async subscriptionAction(
    admin: AuditActor,
    subscriptionId: string,
    input: { action: 'suspend' | 'expire' | 'extend' | 'reactivate'; expiresAt?: Date; note: string },
  ): Promise<void> {
    const now = new Date();
    const userId = await this.prisma.$transaction(async (tx) => {
      const sub = await tx.subscription.findUnique({ where: { id: subscriptionId }, include: { plan: true } });
      if (!sub) throw new ApiError(404, 'subscription_not_found', 'Subscription not found.');
      if (sub.plan.code === 'free') throw new ApiError(409, 'free_plan', 'The Free plan cannot be changed this way.');
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${sub.userId}::uuid FOR UPDATE`;
      const toFree = async () => {
        const free = await tx.plan.findUniqueOrThrow({ where: { code: 'free' } });
        await tx.subscription.createMany({ data: [{ userId: sub.userId, planId: free.id, status: 'active' }], skipDuplicates: true });
      };
      let eventType: string;
      if (input.action === 'suspend' || input.action === 'expire') {
        const target = input.action === 'suspend' ? 'suspended' : 'expired';
        const claimed = await tx.subscription.updateMany({ where: { id: sub.id, status: 'active' }, data: { status: target } });
        if (claimed.count !== 1) throw new ApiError(409, 'invalid_transition', 'Only an active subscription can be changed.');
        await toFree();
        eventType = target;
      } else if (input.action === 'extend') {
        if (sub.status !== 'active') throw new ApiError(409, 'invalid_transition', 'Only an active subscription can be extended.');
        if (!input.expiresAt || (sub.expiresAt && input.expiresAt <= sub.expiresAt)) {
          throw new ApiError(422, 'validation_failed', 'Enter an end date after the current one.');
        }
        this.assertTerm(input.expiresAt, now);
        await tx.subscription.update({ where: { id: sub.id }, data: { expiresAt: input.expiresAt, cancelAtPeriodEnd: false } });
        eventType = 'extended';
      } else {
        if (sub.status !== 'suspended') throw new ApiError(409, 'invalid_transition', 'Only a suspended subscription can be reactivated.');
        const end = input.expiresAt ?? sub.expiresAt;
        if (!end) throw new ApiError(422, 'validation_failed', 'Enter an end date.');
        this.assertTerm(end, now);
        await tx.subscription.updateMany({ where: { userId: sub.userId, status: 'active' }, data: { status: 'cancelled' } });
        await tx.subscription.update({ where: { id: sub.id }, data: { status: 'active', expiresAt: end } });
        eventType = 'reactivated';
      }
      await tx.subscriptionEvent.create({
        data: {
          userId: sub.userId,
          subscriptionId: sub.id,
          type: eventType,
          actorId: admin.id,
          data: {
            plan: sub.plan.code,
            note: input.note,
            from: sub.expiresAt?.toISOString() ?? null,
            to: input.expiresAt?.toISOString() ?? null,
          },
        },
      });
      return sub.userId;
    });
    if (input.action === 'suspend' || input.action === 'expire') {
      await this.notifications.create(
        userId,
        input.action === 'suspend' ? 'sub_suspended' : 'sub_expired',
        { subscriptionId },
        { dedupeKey: `${input.action}:${subscriptionId}:${now.toISOString()}` },
      );
    }
    await this.audit.record(admin, { action: `subscription.${input.action}`, targetType: 'subscription', targetId: subscriptionId });
  }

  async listPlansForAdmin() {
    const plans = await this.prisma.plan.findMany({ orderBy: { sortOrder: 'asc' } });
    return plans.map(toPlanSummary);
  }

  async updatePlan(admin: AuditActor, code: string, patch: Record<string, unknown>) {
    const plan = await this.prisma.plan.findUnique({ where: { code } });
    if (!plan) throw new ApiError(404, 'plan_not_found', 'Plan not found.');
    const next = { ...patch } as Record<string, unknown>;
    const monthly = 'monthlyPrice' in next ? next.monthlyPrice : plan.monthlyPrice;
    const yearly = 'yearlyPrice' in next ? next.yearlyPrice : plan.yearlyPrice;
    if (code === 'free' && (monthly != null || yearly != null)) {
      throw new ApiError(422, 'validation_failed', 'The Free plan has no price.');
    }
    if (code === 'free' && next.isRequestable === true) {
      throw new ApiError(422, 'validation_failed', 'The Free plan cannot be requested.');
    }
    const priced = monthly != null || yearly != null;
    if (priced && !('currency' in next ? next.currency : plan.currency)) {
      throw new ApiError(422, 'validation_failed', 'Choose a currency for the prices.');
    }
    const data = Object.fromEntries(Object.entries(next).filter(([, v]) => v !== undefined)) as Prisma.PlanUpdateInput;
    const updated = await this.prisma.plan.update({ where: { code }, data });
    await this.audit.record(admin, {
      action: 'plan.updated',
      targetType: 'plan',
      targetId: plan.id,
      details: {
        code,
        fields: Object.keys(patch),
        before: { monthlyPrice: plan.monthlyPrice?.toString() ?? null, yearlyPrice: plan.yearlyPrice?.toString() ?? null, currency: plan.currency, quota: plan.monthlyAnalysisQuota },
        after: { monthlyPrice: updated.monthlyPrice?.toString() ?? null, yearlyPrice: updated.yearlyPrice?.toString() ?? null, currency: updated.currency, quota: updated.monthlyAnalysisQuota },
      },
    });
    return toPlanSummary(updated);
  }
}
