import { randomUUID } from 'node:crypto';
import { issueToken } from '../identity/tokens.js';
import type { PrismaService } from '../prisma/prisma.service.js';

export interface TestSession {
  userId: string;
  sessionId: string;
  cookie: string;
  remove: () => Promise<void>;
}

/** A throwaway user with a live session, for specs that only need somebody to be signed in. */
export async function signIn(prisma: PrismaService): Promise<TestSession> {
  const email = `it-session-${randomUUID()}@where2open.test`;
  const user = await prisma.user.create({ data: { email, fullName: 'Session Tester' }, select: { id: true } });
  const { token, hash } = issueToken();
  const session = await prisma.session.create({
    data: { userId: user.id, tokenHash: hash, expiresAt: new Date(Date.now() + 60 * 60 * 1000) },
    select: { id: true },
  });
  return {
    userId: user.id,
    sessionId: session.id,
    cookie: `w2o_session=${token}`,
    remove: async () => {
      await prisma.user.delete({ where: { id: user.id } });
    },
  };
}
