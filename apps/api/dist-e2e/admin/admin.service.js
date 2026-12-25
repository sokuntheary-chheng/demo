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
import { AuditService } from '../audit/audit.service.js';
import { ANALYSIS_KIND, EntitlementService } from '../billing/entitlement.service.js';
import { periodOf } from '../billing/period.js';
import { ApiError } from '../common/api-error.js';
import { PrismaService } from '../prisma/prisma.service.js';
const DAY_MS = 24 * 60 * 60 * 1000;
function assertCanManage(actor, target) {
    if (actor.id === target.id) {
        throw new ApiError(409, 'cannot_manage_self', 'You cannot change your own account here.');
    }
    if (actor.role !== 'super_admin' && target.role !== 'user') {
        throw new ApiError(403, 'forbidden', 'Only a super admin can manage another admin.');
    }
}
let AdminService = class AdminService {
    prisma;
    entitlements;
    audit;
    constructor(prisma, entitlements, audit) {
        this.prisma = prisma;
        this.entitlements = entitlements;
        this.audit = audit;
    }
    async overview() {
        const weekAgo = new Date(Date.now() - 7 * DAY_MS);
        const [total, suspended, newThisWeek, pendingUpgrades, openSupport, queued, running, failed, done] = await Promise.all([
            this.prisma.user.count({ where: { deletedAt: null } }),
            this.prisma.user.count({ where: { isActive: false, deletedAt: null } }),
            this.prisma.user.count({ where: { createdAt: { gte: weekAgo }, deletedAt: null } }),
            this.prisma.upgradeRequest.count({ where: { status: 'pending' } }),
            this.prisma.supportMessage.count({ where: { status: { in: ['open', 'in_progress'] } } }),
            this.prisma.analysisRun.count({ where: { status: 'queued' } }),
            this.prisma.analysisRun.count({ where: { status: 'running' } }),
            this.prisma.analysisRun.count({ where: { status: 'failed', updatedAt: { gte: weekAgo } } }),
            this.prisma.analysisRun.count({ where: { status: 'done', completedAt: { gte: weekAgo } } }),
        ]);
        return {
            users: { total, active: total - suspended, suspended, newThisWeek },
            pendingUpgrades,
            openSupport,
            runs: { queued, running, failedLast7d: failed, doneLast7d: done },
        };
    }
    async listUsers(filter) {
        const where = {
            deletedAt: filter.status === 'deleted' ? { not: null } : null,
            ...(filter.role ? { role: filter.role } : {}),
            ...(filter.status === 'active' || filter.status === 'suspended' ? { isActive: filter.status === 'active' } : {}),
            ...(filter.q
                ? {
                    OR: [
                        { email: { contains: filter.q, mode: 'insensitive' } },
                        { fullName: { contains: filter.q, mode: 'insensitive' } },
                    ],
                }
                : {}),
        };
        const [total, rows] = await Promise.all([
            this.prisma.user.count({ where }),
            this.prisma.user.findMany({
                where,
                orderBy: { createdAt: 'desc' },
                take: filter.limit,
                skip: filter.offset,
                include: {
                    subscriptions: { where: { status: 'active' }, include: { plan: { select: { code: true } } }, take: 1 },
                    _count: { select: { analysisRuns: true } },
                },
            }),
        ]);
        const seen = await this.prisma.session.groupBy({
            by: ['userId'],
            where: { userId: { in: rows.map((r) => r.id) } },
            _max: { lastSeenAt: true },
        });
        const lastSeen = new Map(seen.map((s) => [s.userId, s._max.lastSeenAt]));
        const now = new Date();
        return {
            total,
            items: rows.map((row) => {
                const sub = row.subscriptions[0];
                const live = sub && (!sub.expiresAt || sub.expiresAt > now);
                return {
                    id: row.id,
                    email: row.email,
                    fullName: row.fullName,
                    role: row.role,
                    isActive: row.isActive,
                    deleted: row.deletedAt !== null,
                    emailVerified: row.emailVerifiedAt !== null,
                    planCode: live ? sub.plan.code : 'free',
                    createdAt: row.createdAt.toISOString(),
                    lastSeenAt: lastSeen.get(row.id)?.toISOString() ?? null,
                    runCount: row._count.analysisRuns,
                };
            }),
        };
    }
    async userDetail(id) {
        const row = await this.prisma.user.findUnique({ where: { id }, include: { _count: { select: { analysisRuns: true } } } });
        if (!row)
            throw new ApiError(404, 'user_not_found', 'User not found.');
        const entitlement = await this.entitlements.entitlementFor(id);
        const usage = await this.entitlements.usage(id, entitlement.plan.monthlyAnalysisQuota);
        const [sessions, lastSeen, runs, events] = await Promise.all([
            this.prisma.session.count({ where: { userId: id, revokedAt: null, expiresAt: { gt: new Date() } } }),
            this.prisma.session.aggregate({ where: { userId: id }, _max: { lastSeenAt: true } }),
            this.prisma.analysisRun.findMany({
                where: { userId: id, deletedAt: null },
                orderBy: { createdAt: 'desc' },
                take: 5,
                select: { id: true, name: true, status: true, createdAt: true },
            }),
            this.prisma.subscriptionEvent.findMany({
                where: { userId: id },
                orderBy: { createdAt: 'desc' },
                take: 8,
                select: { type: true, createdAt: true },
            }),
        ]);
        return {
            id: row.id,
            email: row.email,
            fullName: row.fullName,
            role: row.role,
            isActive: row.isActive,
            deleted: row.deletedAt !== null,
            emailVerified: row.emailVerifiedAt !== null,
            planCode: entitlement.plan.code,
            createdAt: row.createdAt.toISOString(),
            lastSeenAt: lastSeen._max.lastSeenAt?.toISOString() ?? null,
            runCount: row._count.analysisRuns,
            planExpiresAt: entitlement.expiresAt?.toISOString() ?? null,
            usedThisMonth: usage.used,
            quota: usage.quota,
            activeSessions: sessions,
            recentRuns: runs.map((r) => ({ id: r.id, name: r.name, status: r.status, createdAt: r.createdAt.toISOString() })),
            recentEvents: events.map((e) => ({ type: e.type, createdAt: e.createdAt.toISOString() })),
        };
    }
    async setActive(actor, id, active, reason) {
        const target = await this.prisma.user.findUnique({ where: { id }, select: { id: true, role: true, isActive: true, deletedAt: true } });
        if (!target || target.deletedAt)
            throw new ApiError(404, 'user_not_found', 'User not found.');
        assertCanManage(actor, { id, role: target.role });
        if (target.isActive === active)
            return;
        await this.prisma.$transaction([
            this.prisma.user.update({ where: { id }, data: { isActive: active } }),
            ...(active
                ? []
                : [this.prisma.session.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } })]),
        ]);
        await this.audit.record(actor, {
            action: active ? 'user.reactivated' : 'user.suspended',
            targetType: 'user',
            targetId: id,
            details: reason ? { reason } : {},
        });
    }
    async restoreUser(actor, id) {
        const target = await this.prisma.user.findUnique({ where: { id }, select: { id: true, role: true, deletedAt: true } });
        if (!target)
            throw new ApiError(404, 'user_not_found', 'User not found.');
        assertCanManage(actor, { id, role: target.role });
        if (!target.deletedAt)
            throw new ApiError(409, 'not_deleted', 'This account is not deleted.');
        await this.prisma.user.update({ where: { id }, data: { deletedAt: null, isActive: true, failedLogins: 0, lockedUntil: null } });
        await this.audit.record(actor, { action: 'user.restored', targetType: 'user', targetId: id });
    }
    async setRole(actor, id, role) {
        const target = await this.prisma.user.findUnique({ where: { id }, select: { id: true, role: true, deletedAt: true } });
        if (!target || target.deletedAt)
            throw new ApiError(404, 'user_not_found', 'User not found.');
        if (actor.id === id)
            throw new ApiError(409, 'cannot_manage_self', 'You cannot change your own role.');
        if (target.role === role)
            return;
        await this.prisma.user.update({ where: { id }, data: { role } });
        await this.audit.record(actor, {
            action: 'user.role_changed',
            targetType: 'user',
            targetId: id,
            details: { from: target.role, to: role },
        });
    }
    async businessTypes() {
        const [rows, events] = await Promise.all([
            this.prisma.businessCategory.findMany({ orderBy: [{ isActive: 'desc' }, { parentCategory: 'asc' }, { name: 'asc' }] }),
            this.prisma.auditEvent.findMany({
                where: { action: { in: ['business_type.enabled', 'business_type.disabled'] } },
                orderBy: { createdAt: 'desc' },
                take: 300,
            }),
        ]);
        const latest = new Map();
        for (const e of events)
            if (e.targetId && !latest.has(e.targetId))
                latest.set(e.targetId, e);
        return rows.map((r) => {
            const e = latest.get(r.slug);
            const details = (e?.details ?? {});
            return {
                slug: r.slug,
                name: r.name,
                group: r.parentCategory,
                isActive: r.isActive,
                isTuned: r.isTuned,
                competitorPlaceTypes: r.competitorCategories.length,
                driverPlaceTypes: r.driverCategories.length,
                lastChange: e
                    ? {
                        action: e.action === 'business_type.enabled' ? 'enabled' : 'disabled',
                        note: details.note ?? null,
                        at: e.createdAt.toISOString(),
                        by: e.actorEmail,
                    }
                    : null,
            };
        });
    }
    async setBusinessTypeActive(actor, slug, active, note) {
        const type = await this.prisma.businessCategory.findUnique({ where: { slug } });
        if (!type)
            throw new ApiError(404, 'business_type_not_found', 'Business type not found.');
        if (type.isActive === active)
            return;
        if (active) {
            if (type.competitorCategories.length === 0 || type.driverCategories.length === 0) {
                throw new ApiError(422, 'business_type_not_mapped', 'This type has no competitor or customer place types mapped yet.');
            }
            await this.prisma.businessCategory.update({ where: { slug }, data: { isActive: true, isTuned: false } });
        }
        else {
            const others = await this.prisma.businessCategory.count({ where: { isActive: true, slug: { not: slug } } });
            if (others === 0)
                throw new ApiError(409, 'last_active_type', 'At least one business type must stay available.');
            if (type.isTuned) {
                const tunedOthers = await this.prisma.businessCategory.count({ where: { isActive: true, isTuned: true, slug: { not: slug } } });
                if (tunedOthers === 0)
                    throw new ApiError(409, 'last_tuned_type', 'The last hand-tuned business type cannot be switched off.');
            }
            await this.prisma.businessCategory.update({ where: { slug }, data: { isActive: false } });
        }
        await this.audit.record(actor, {
            action: active ? 'business_type.enabled' : 'business_type.disabled',
            targetType: 'business_type',
            targetId: slug,
            details: note ? { note } : {},
        });
    }
    async plans() {
        const [plans, counts] = await Promise.all([
            this.prisma.plan.findMany({ orderBy: { sortOrder: 'asc' } }),
            this.prisma.subscription.groupBy({ by: ['planId'], where: { status: 'active' }, _count: { _all: true } }),
        ]);
        const byPlan = new Map(counts.map((c) => [c.planId, c._count._all]));
        return plans.map((p) => ({
            code: p.code,
            name: p.name,
            monthlyAnalysisQuota: p.monthlyAnalysisQuota,
            activeSubscribers: byPlan.get(p.id) ?? 0,
        }));
    }
    async usage(limit = 50) {
        const start = periodOf(new Date()).start;
        const grouped = await this.prisma.usageRecord.groupBy({
            by: ['userId'],
            where: { kind: ANALYSIS_KIND, createdAt: { gte: start, lt: periodOf(new Date()).end }, status: { in: ['reserved', 'committed'] } },
            _count: { _all: true },
            orderBy: { _count: { userId: 'desc' } },
            take: limit,
        });
        if (grouped.length === 0)
            return [];
        const ids = grouped.map((g) => g.userId);
        const [users, subs, free] = await Promise.all([
            this.prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, email: true, fullName: true } }),
            this.prisma.subscription.findMany({ where: { userId: { in: ids }, status: 'active' }, include: { plan: true } }),
            this.prisma.plan.findUniqueOrThrow({ where: { code: 'free' } }),
        ]);
        const userById = new Map(users.map((u) => [u.id, u]));
        const subByUser = new Map(subs.map((s) => [s.userId, s]));
        const now = new Date();
        return grouped.flatMap((g) => {
            const user = userById.get(g.userId);
            if (!user)
                return [];
            const sub = subByUser.get(g.userId);
            const plan = sub && (!sub.expiresAt || sub.expiresAt > now) ? sub.plan : free;
            return [
                {
                    userId: user.id,
                    email: user.email,
                    fullName: user.fullName,
                    planCode: plan.code,
                    used: g._count._all,
                    quota: plan.monthlyAnalysisQuota,
                },
            ];
        });
    }
    async jobs(filter, limit = 50) {
        const weekAgo = new Date(Date.now() - 7 * DAY_MS);
        const where = filter === 'active'
            ? { status: { in: ['queued', 'running'] } }
            : filter === 'failed'
                ? { status: 'failed', updatedAt: { gte: weekAgo } }
                : { status: { in: ['done', 'failed', 'cancelled'] }, updatedAt: { gte: weekAgo } };
        const rows = await this.prisma.analysisRun.findMany({
            where,
            orderBy: { createdAt: 'desc' },
            take: limit,
            include: { user: { select: { id: true, email: true } } },
        });
        return rows.map((r) => ({
            id: r.id,
            name: r.name,
            kind: r.kind,
            status: r.status,
            stage: r.stage,
            progress: r.progress,
            attempts: r.attempts,
            errorMessage: r.errorMessage,
            createdAt: r.createdAt.toISOString(),
            startedAt: r.startedAt?.toISOString() ?? null,
            completedAt: r.completedAt?.toISOString() ?? null,
            heartbeatAt: r.heartbeatAt?.toISOString() ?? null,
            user: r.user,
        }));
    }
    async cancelJob(actor, id) {
        const run = await this.prisma.analysisRun.findUnique({ where: { id } });
        if (!run)
            throw new ApiError(404, 'run_not_found', 'Analysis not found.');
        if (run.status === 'queued') {
            const moved = await this.prisma.analysisRun.updateMany({
                where: { id, status: 'queued' },
                data: { status: 'cancelled', completedAt: new Date(), cancelRequested: true },
            });
            if (moved.count === 1 && run.usageRecordId)
                await this.entitlements.release(run.usageRecordId);
        }
        else if (run.status === 'running') {
            await this.prisma.analysisRun.updateMany({ where: { id, status: 'running' }, data: { cancelRequested: true } });
        }
        else {
            throw new ApiError(409, 'run_not_active', 'This analysis is not running.');
        }
        await this.audit.record(actor, { action: 'job.cancelled', targetType: 'analysis_run', targetId: id });
    }
};
AdminService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [PrismaService,
        EntitlementService,
        AuditService])
], AdminService);
export { AdminService };
//# sourceMappingURL=admin.service.js.map