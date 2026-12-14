import { Injectable } from '@nestjs/common';
import { ApiError } from '../common/api-error.js';
import { AuditService } from '../audit/audit.service.js';
import { verifyPassword } from '../identity/password.js';
import { PrismaService } from '../prisma/prisma.service.js';

const EXPORT_LIMIT = 5000;

export interface AccountExport {
  exportedAt: string;
  note: string;
  profile: unknown;
  preferences: unknown;
  subscription: unknown;
  upgradeRequests: unknown[];
  businesses: unknown[];
  runs: unknown[];
  analyses: unknown[];
  savedLocations: unknown[];
  notes: unknown[];
  comparisons: unknown[];
  reports: unknown[];
  notifications: unknown[];
  supportMessages: unknown[];
}

@Injectable()
export class AccountService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** Everything the person entered or generated. Passwords, session tokens and other people's data are never included. */
  async export(userId: string): Promise<AccountExport> {
    const take = EXPORT_LIMIT;
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { id: true, email: true, fullName: true, role: true, createdAt: true, emailVerifiedAt: true },
    });
    const [preferences, subscriptions, events, requests, businesses, runs, analyses, saved, notes, comparisons, reports, notifications, support] =
      await Promise.all([
        this.prisma.userPreference.findUnique({
          where: { userId },
          select: {
            language: true,
            timezone: true,
            dateFormat: true,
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

  /**
   * Removes the account and everything it owns in one transaction. Open data is never touched. The last active super
   * admin cannot be deleted, so the system always has someone who can manage it.
   */
  async deleteAccount(userId: string, password: string): Promise<void> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { id: true, email: true, role: true, passwordHash: true },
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
    await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`DELETE FROM ai_conversations WHERE user_id = ${userId}::uuid`;
      await tx.$executeRaw`DELETE FROM location_comparisons WHERE user_id = ${userId}::uuid`;
      await tx.$executeRaw`DELETE FROM research_notes WHERE user_id = ${userId}::uuid`;
      await tx.$executeRaw`DELETE FROM saved_locations WHERE project_id IN (SELECT id FROM research_projects WHERE user_id = ${userId}::uuid)`;
      await tx.$executeRaw`DELETE FROM location_analyses WHERE discovery_search_id IN (SELECT id FROM discovery_searches WHERE user_id = ${userId}::uuid)`;
      await tx.$executeRaw`DELETE FROM candidate_locations WHERE discovery_search_id IN (SELECT id FROM discovery_searches WHERE user_id = ${userId}::uuid)`;
      await tx.$executeRaw`DELETE FROM discovery_searches WHERE user_id = ${userId}::uuid`;
      await tx.$executeRaw`DELETE FROM research_projects WHERE user_id = ${userId}::uuid`;
      await tx.$executeRaw`DELETE FROM analysis_runs WHERE user_id = ${userId}::uuid`;
      await tx.$executeRaw`DELETE FROM business_profiles WHERE user_id = ${userId}::uuid`;
      await tx.$executeRaw`DELETE FROM scoring_configs WHERE owner_id = ${userId}::uuid`;
      await tx.$executeRaw`DELETE FROM subscription_events WHERE user_id = ${userId}::uuid`;
      await tx.$executeRaw`DELETE FROM dev_mails WHERE to_email = ${user.email}`;
      await tx.$executeRaw`UPDATE audit_events SET actor_email = NULL WHERE actor_id = ${userId}::uuid`;
      await tx.$executeRaw`DELETE FROM users WHERE id = ${userId}::uuid`;
    });
    await this.audit.record(null, { action: 'account.deleted', targetType: 'user', targetId: userId });
  }
}
