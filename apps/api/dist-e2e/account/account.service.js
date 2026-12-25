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
import { ApiError } from '../common/api-error.js';
import { AuditService } from '../audit/audit.service.js';
import { verifyPassword } from '../identity/password.js';
import { PrismaService } from '../prisma/prisma.service.js';
const EXPORT_LIMIT = 5000;
let AccountService = class AccountService {
    prisma;
    audit;
    constructor(prisma, audit) {
        this.prisma = prisma;
        this.audit = audit;
    }
    async export(userId) {
        const take = EXPORT_LIMIT;
        const user = await this.prisma.user.findUniqueOrThrow({
            where: { id: userId },
            select: { id: true, email: true, fullName: true, role: true, createdAt: true, emailVerifiedAt: true },
        });
        const [preferences, subscriptions, events, requests, businesses, runs, analyses, saved, notes, comparisons, reports, notifications, support] = await Promise.all([
            this.prisma.userPreference.findUnique({
                where: { userId },
                select: {
                    language: true,
                    timezone: true,
                    dateFormat: true,
                    numberFormat: true,
                    theme: true,
                    defaultRadiusM: true,
                    mapPreferences: true,
                    notificationPreferences: true,
                },
            }),
            this.prisma.subscription.findMany({
                where: { userId },
                include: { plan: { select: { code: true } } },
                orderBy: { startsAt: 'desc' },
                take,
            }),
            this.prisma.subscriptionEvent.findMany({
                where: { userId },
                select: { type: true, createdAt: true },
                orderBy: { createdAt: 'desc' },
                take,
            }),
            this.prisma.upgradeRequest.findMany({
                where: { userId },
                include: { requestedPlan: { select: { code: true } } },
                orderBy: { createdAt: 'desc' },
                take,
            }),
            this.prisma.businessProfile.findMany({
                where: { userId },
                include: { category: { select: { slug: true } } },
                orderBy: { createdAt: 'desc' },
                take,
            }),
            this.prisma.analysisRun.findMany({
                where: { userId, deletedAt: null },
                select: {
                    id: true,
                    name: true,
                    kind: true,
                    status: true,
                    inputs: true,
                    summary: true,
                    bestScore: true,
                    createdAt: true,
                    completedAt: true,
                },
                orderBy: { createdAt: 'desc' },
                take,
            }),
            this.prisma.locationAnalysis.findMany({
                where: { run: { userId } },
                select: {
                    id: true,
                    analysisRunId: true,
                    rank: true,
                    overallScore: true,
                    confidenceLevel: true,
                    inputSnapshot: true,
                    createdAt: true,
                },
                orderBy: { createdAt: 'desc' },
                take,
            }),
            this.prisma.savedLocation.findMany({
                where: { project: { userId } },
                select: { id: true, label: true, notes: true, locationAnalysisId: true, createdAt: true },
                take,
            }),
            this.prisma.researchNote.findMany({
                where: { userId, deletedAt: null },
                select: { id: true, title: true, content: true, locationAnalysisId: true, createdAt: true },
                take,
            }),
            this.prisma.locationComparison.findMany({
                where: { userId },
                select: { id: true, name: true, comparisonSummary: true, createdAt: true },
                take,
            }),
            this.prisma.report.findMany({
                where: { userId },
                select: { id: true, runId: true, version: true, title: true, data: true, createdAt: true },
                orderBy: { createdAt: 'desc' },
                take,
            }),
            this.prisma.notification.findMany({
                where: { userId },
                select: { type: true, data: true, readAt: true, createdAt: true },
                orderBy: { createdAt: 'desc' },
                take,
            }),
            this.prisma.supportMessage.findMany({
                where: { userId },
                select: { kind: true, subject: true, message: true, rating: true, status: true, createdAt: true },
                take,
            }),
        ]);
        return {
            exportedAt: new Date().toISOString(),
            note: 'Your Where2Open data. Open-data layers (places, roads, population) are public and not included.',
            profile: user,
            preferences,
            subscription: {
                history: subscriptions.map((s) => ({
                    plan: s.plan.code,
                    status: s.status,
                    startsAt: s.startsAt,
                    expiresAt: s.expiresAt,
                })),
                events,
            },
            upgradeRequests: requests.map((r) => ({
                plan: r.requestedPlan.code,
                message: r.message,
                status: r.status,
                decisionNote: r.decisionNote,
                createdAt: r.createdAt,
            })),
            businesses: businesses.map((b) => ({
                id: b.id,
                name: b.name,
                category: b.category.slug,
                description: b.description,
                budgetMin: b.budgetMin,
                budgetMax: b.budgetMax,
                currency: b.currency,
                locationPreferences: b.locationPreferences,
                createdAt: b.createdAt,
            })),
            runs,
            analyses,
            savedLocations: saved,
            notes,
            comparisons,
            reports,
            notifications,
            supportMessages: support,
        };
    }
    async deleteAccount(userId, password) {
        const user = await this.prisma.user.findUniqueOrThrow({
            where: { id: userId },
            select: { id: true, role: true, passwordHash: true },
        });
        if (!user.passwordHash || !(await verifyPassword(password, user.passwordHash))) {
            throw new ApiError(403, 'wrong_password', 'The password is not correct.');
        }
        if (user.role === 'super_admin') {
            const others = await this.prisma.user.count({ where: { role: 'super_admin', isActive: true, id: { not: userId } } });
            if (others === 0) {
                throw new ApiError(409, 'last_super_admin', 'You are the only super admin. Make someone else a super admin first.');
            }
        }
        const now = new Date();
        await this.prisma.$transaction([
            this.prisma.user.update({ where: { id: userId }, data: { deletedAt: now, isActive: false } }),
            this.prisma.session.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: now } }),
            this.prisma.emailToken.updateMany({ where: { userId, usedAt: null }, data: { usedAt: now } }),
        ]);
        await this.audit.record(null, { action: 'account.deleted', targetType: 'user', targetId: userId });
    }
};
AccountService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [PrismaService,
        AuditService])
], AccountService);
export { AccountService };
//# sourceMappingURL=account.service.js.map