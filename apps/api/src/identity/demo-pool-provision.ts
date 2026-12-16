import { randomBytes } from 'node:crypto';
import { emailSchema } from '@where2open/contracts';
import type { PrismaService } from '../prisma/prisma.service.js';
import { ensureDemoAccount } from './demo-accounts.js';
import { eraseDemoData } from './demo-erase.js';

type Db = Parameters<typeof ensureDemoAccount>[0];

export const DEMO_POOL_MAX = 100;
const PLAN_DAYS = 3650;

export function demoEmail(index: number, domain: string): string {
  return `demo${String(index).padStart(2, '0')}@${domain}`;
}

/**
 * Creates or tops up the shared demo accounts. Each gets a random password that is hashed and forgotten: the accounts are
 * entered by the server (POST /auth/demo), never with a password, so nothing here needs to be kept secret.
 */
export async function provisionDemoPool(db: Db, options: { count: number; domain: string }): Promise<{ created: number; existing: number }> {
  if (!Number.isInteger(options.count) || options.count < 1 || options.count > DEMO_POOL_MAX) {
    throw new Error(`The pool size must be a whole number from 1 to ${DEMO_POOL_MAX}.`);
  }
  if (!emailSchema.safeParse(demoEmail(1, options.domain)).success) throw new Error('That domain does not make a valid email address.');
  let created = 0;
  for (let i = 1; i <= options.count; i++) {
    const result = await ensureDemoAccount(db, {
      email: demoEmail(i, options.domain),
      fullName: 'Demo visitor',
      password: randomBytes(24).toString('base64url'),
      role: 'user',
      planCode: 'business',
      planDays: PLAN_DAYS,
      isDemo: true,
    });
    if (result === 'created') created++;
  }
  return { created, existing: options.count - created };
}

/** Deletes the pool accounts at a domain together with everything they hold. For test pools and for starting over. */
export async function removeDemoPool(db: Pick<PrismaService, 'user' | '$transaction'>, domain: string): Promise<number> {
  const users = await db.user.findMany({ where: { isDemo: true, email: { endsWith: `@${domain}` } }, select: { id: true } });
  for (const { id } of users) {
    await db.$transaction(async (tx) => {
      await eraseDemoData(tx, id);
      await tx.subscriptionEvent.deleteMany({ where: { userId: id } });
      await tx.user.delete({ where: { id } });
    });
  }
  return users.length;
}
