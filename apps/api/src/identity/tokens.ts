import { createHash, randomBytes } from 'node:crypto';

export interface IssuedToken {
  token: string;
  hash: string;
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/** An opaque random token. Only its SHA-256 hash is stored, so a database leak does not expose live sessions or links. */
export function issueToken(): IssuedToken {
  const token = randomBytes(32).toString('base64url');
  return { token, hash: hashToken(token) };
}
