import { randomBytes } from 'node:crypto';
import { emailSchema } from '@where2open/contracts';
import { ensureDemoAccount } from './demo-accounts.js';
import { eraseDemoData } from './demo-erase.js';
export const DEMO_POOL_MAX = 100;
const PLAN_DAYS = 3650;
export function demoEmail(index, domain) {
    return `demo${String(index).padStart(2, '0')}@${domain}`;
}
export async function provisionDemoPool(db, options) {
    if (!Number.isInteger(options.count) || options.count < 1 || options.count > DEMO_POOL_MAX) {
        throw new Error(`The pool size must be a whole number from 1 to ${DEMO_POOL_MAX}.`);
    }
    if (!emailSchema.safeParse(demoEmail(1, options.domain)).success)
        throw new Error('That domain does not make a valid email address.');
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
        if (result === 'created')
            created++;
    }
    return { created, existing: options.count - created };
}
export async function removeDemoPool(db, domain) {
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
//# sourceMappingURL=demo-pool-provision.js.map