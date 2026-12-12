import { Injectable } from '@nestjs/common';
import type {
  AdminUpgradeRequestView,
  SubscriptionView,
  UpgradeRequestView,
} from '@where2open/contracts';
import { ApiError } from '../common/api-error.js';
import { Prisma } from '../generated/prisma/client.js';
import { AuditService, type AuditActor } from '../audit/audit.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { EntitlementService, toPlanSummary } from './entitlement.service.js';

const MAX_APPROVAL_DAYS = 800;
const DAY_MS = 24 * 60 * 60 * 1000;

type RequestRow = Prisma.UpgradeRequestGetPayload<{ include: { requestedPlan: true } }>;

function toView(row: RequestRow): UpgradeRequestView {
  return {
    id: row.id,
    planCode: row.requestedPlan.code,
    planName: row.requestedPlan.name,
    message: row.message,
    status: row.status,
    decisionNote: row.decisionNote,
    createdAt: row.createdAt.toISOString(),
    decidedAt: row.decidedAt?.toISOString() ?? null,
  };
}

@Injectable()
export class BillingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly entitlements: EntitlementService,
    private readonly audit: AuditService,
  ) {}

  async listPlans() {
    const plans = await this.prisma.plan.findMany({ orderBy: { sortOrder: 'asc' } });
    return plans.map(toPlanSummary);
  }

  async subscriptionFor(userId: string): Promise<SubscriptionView> {
    const entitlement = await this.entitlements.entitlementFor(userId);
    const usage = await this.entitlements.usage(userId, entitlement.plan.monthlyAnalysisQuota);
    const rows = await this.prisma.upgradeRequest.findMany({
      where: { userId },
      include: { requestedPlan: true },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
    const requests = rows.map(toView);
    return {
      plan: toPlanSummary(entitlement.plan),
      status: entitlement.status,
      expiresAt: entitlement.expiresAt?.toISOString() ?? null,
      usage,
      pendingRequest: requests.find((r) => r.status === 'pending') ?? null,
      requests,
    };
  }

  async createRequest(userId: string, planCode: string, message?: string): Promise<UpgradeRequestView> {
    const plan = await this.prisma.plan.findUnique({ where: { code: planCode } });
    if (!plan?.isRequestable) throw new ApiError(404, 'plan_not_found', 'This plan cannot be requested.');
    const current = await this.entitlements.entitlementFor(userId);
    if (current.plan.code === plan.code) {
      throw new ApiError(409, 'already_on_plan', 'You are already on this plan.');
    }
    try {
      const row = await this.prisma.upgradeRequest.create({
        data: { userId, requestedPlanId: plan.id, message: message || null },
        include: { requestedPlan: true },
      });
      await this.prisma.subscriptionEvent.create({
        data: { userId, type: 'upgrade_requested', actorId: userId, data: { plan: plan.code, requestId: row.id } },
      });
      return toView(row);
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new ApiError(409, 'request_pending', 'You already have a request waiting for a decision.');
      }
      throw e;
    }
  }

  async cancelRequest(userId: string, requestId: string): Promise<void> {
    const result = await this.prisma.upgradeRequest.updateMany({
      where: { id: requestId, userId, status: 'pending' },
      data: { status: 'cancelled', decidedAt: new Date() },
    });
    if (result.count === 0) throw new ApiError(404, 'request_not_found', 'Request not found.');
  }

  async listForAdmin(status: 'pending' | 'approved' | 'rejected' | 'cancelled'): Promise<AdminUpgradeRequestView[]> {
    const rows = await this.prisma.upgradeRequest.findMany({
      where: { status },
      include: { requestedPlan: true, user: { select: { id: true, email: true, fullName: true } } },
      orderBy: { createdAt: 'asc' },
      take: 100,
    });
    const result: AdminUpgradeRequestView[] = [];
    for (const row of rows) {
      const current = await this.entitlements.entitlementFor(row.userId);
      result.push({ ...toView(row), user: row.user, currentPlanCode: current.plan.code });
    }
    return result;
  }

  /** Activates the plan by hand. Payment is arranged outside the app, and a request never marks anyone as paid (D-35). */
  async approve(admin: AuditActor, requestId: string, expiresAt: Date, note?: string): Promise<void> {
    const adminId = admin.id;
    const now = new Date();
    if (expiresAt <= now) throw new ApiError(422, 'validation_failed', 'The end date must be in the future.');
    if (expiresAt.getTime() - now.getTime() > MAX_APPROVAL_DAYS * DAY_MS) {
      throw new ApiError(422, 'validation_failed', 'The end date is too far away.');
    }
    await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.upgradeRequest.updateMany({
        where: { id: requestId, status: 'pending' },
        data: { status: 'approved', decidedById: adminId, decidedAt: now, decisionNote: note || null },
      });
      if (claimed.count !== 1) throw new ApiError(409, 'request_not_pending', 'This request was already decided.');
      const request = await tx.upgradeRequest.findUniqueOrThrow({ where: { id: requestId }, include: { requestedPlan: true } });
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${request.userId}::uuid FOR UPDATE`;
      await tx.subscription.updateMany({
        where: { userId: request.userId, status: 'active' },
        data: { status: 'cancelled' },
      });
      const subscription = await tx.subscription.create({
        data: { userId: request.userId, planId: request.requestedPlanId, status: 'active', expiresAt },
      });
      await tx.subscriptionEvent.create({
        data: {
          userId: request.userId,
          subscriptionId: subscription.id,
          type: 'upgrade_approved',
          actorId: adminId,
          data: { plan: request.requestedPlan.code, expiresAt: expiresAt.toISOString(), requestId, note: note ?? null },
        },
      });
    });
    await this.audit.record(admin, {
      action: 'upgrade.approved',
      targetType: 'upgrade_request',
      targetId: requestId,
      details: { expiresAt: expiresAt.toISOString() },
    });
  }

  async reject(admin: AuditActor, requestId: string, note: string): Promise<void> {
    const adminId = admin.id;
    const request = await this.prisma.upgradeRequest.findUnique({ where: { id: requestId } });
    const claimed = await this.prisma.upgradeRequest.updateMany({
      where: { id: requestId, status: 'pending' },
      data: { status: 'rejected', decidedById: adminId, decidedAt: new Date(), decisionNote: note },
    });
    if (!request || claimed.count !== 1) throw new ApiError(409, 'request_not_pending', 'This request was already decided.');
    await this.prisma.subscriptionEvent.create({
      data: { userId: request.userId, type: 'upgrade_rejected', actorId: adminId, data: { requestId, note } },
    });
    await this.audit.record(admin, { action: 'upgrade.rejected', targetType: 'upgrade_request', targetId: requestId });
  }
}
