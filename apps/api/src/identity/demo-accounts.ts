import type { UserRole } from '@where2open/contracts';
import { PrismaService } from '../prisma/prisma.service.js';
import { hashPassword } from './password.js';

export interface DemoAccountSpec {
  email: string;
  fullName: string;
  password: string;
  role: UserRole;
  planCode: 'free' | 'business' | 'enterprise';
  planDays?: number;
  isDemo?: boolean;
}

export type DemoAccountResult = 'created' | 'password_reset' | 'unchanged';

type Db = Pick<PrismaService, 'user' | 'plan' | 'subscription' | 'subscriptionEvent' | '$transaction'>;

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Creates an account that is already email-confirmed and onboarded, for pilots with no mail sender (D-52).
 * An existing account keeps its password unless resetPassword is set. The password is only ever hashed, never kept.
 */
export async function ensureDemoAccount(
  db: Db,
  spec: DemoAccountSpec,
  options: { resetPassword?: boolean; now?: Date } = {},
): Promise<DemoAccountResult> {
  const now = options.now ?? new Date();
  const existing = await db.user.findUnique({ where: { email: spec.email }, select: { id: true, isDemo: true } });
  let result: DemoAccountResult = 'unchanged';
  let userId: string;
  if (existing) {
    userId = existing.id;
    if (spec.isDemo && !existing.isDemo) await db.user.update({ where: { id: userId }, data: { isDemo: true } });
    if (options.resetPassword) {
      await db.user.update({
        where: { id: userId },
        data: { passwordHash: await hashPassword(spec.password), failedLogins: 0, lockedUntil: null },
      });
      result = 'password_reset';
    }
  } else {
    const created = await db.user.create({
      data: {
        email: spec.email,
        fullName: spec.fullName,
        passwordHash: await hashPassword(spec.password),
        role: spec.role,
        isDemo: spec.isDemo ?? false,
        emailVerifiedAt: now,
        onboardedAt: now,
      },
      select: { id: true },
    });
    userId = created.id;
    result = 'created';
  }
  if (result === 'created' || spec.planCode !== 'free') {
    const plan = await db.plan.findUniqueOrThrow({ where: { code: spec.planCode } });
    const active = await db.subscription.findFirst({ where: { userId, status: 'active' } });
    if (!active || active.planId !== plan.id) {
      await db.$transaction(async (tx) => {
        await tx.subscription.updateMany({ where: { userId, status: 'active' }, data: { status: 'cancelled' } });
        const subscription = await tx.subscription.create({
          data: {
            userId,
            planId: plan.id,
            status: 'active',
            expiresAt: spec.planCode === 'free' ? null : new Date(now.getTime() + (spec.planDays ?? 90) * DAY_MS),
          },
        });
        await tx.subscriptionEvent.create({
          data: { userId, subscriptionId: subscription.id, type: 'demo_account', data: { plan: spec.planCode } },
        });
      });
    }
  }
  return result;
}
