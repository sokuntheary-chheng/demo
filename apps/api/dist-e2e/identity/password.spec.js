import { describe, expect, it } from '@jest/globals';
import { hashPassword, verifyPassword } from './password.js';
import { hashToken, issueToken } from './tokens.js';
describe('password hashing', () => {
    it('accepts the right password and rejects a wrong one', async () => {
        const stored = await hashPassword('correct horse battery');
        expect(stored.startsWith('scrypt$')).toBe(true);
        expect(await verifyPassword('correct horse battery', stored)).toBe(true);
        expect(await verifyPassword('correct horse batter', stored)).toBe(false);
    });
    it('salts every hash', async () => {
        expect(await hashPassword('same password here')).not.toBe(await hashPassword('same password here'));
    });
    it('rejects a malformed stored value instead of throwing', async () => {
        expect(await verifyPassword('x', 'plain-text')).toBe(false);
    });
});
describe('tokens', () => {
    it('stores only a hash that matches the issued token', () => {
        const { token, hash } = issueToken();
        expect(token.length).toBeGreaterThanOrEqual(40);
        expect(hash).toBe(hashToken(token));
        expect(hash).not.toContain(token);
        expect(issueToken().token).not.toBe(token);
    });
});
//# sourceMappingURL=password.spec.js.map