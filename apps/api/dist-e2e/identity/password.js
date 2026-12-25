import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
const N = 2 ** 16;
const R = 8;
const P = 1;
const KEY_LENGTH = 32;
const MAX_MEMORY = 256 * 1024 * 1024;
function derive(password, salt, n, r, p) {
    const options = { N: n, r, p, maxmem: MAX_MEMORY };
    return new Promise((resolve, reject) => {
        scrypt(password.normalize('NFKC'), salt, KEY_LENGTH, options, (error, key) => error ? reject(error) : resolve(key));
    });
}
export async function hashPassword(password) {
    const salt = randomBytes(16);
    const key = await derive(password, salt, N, R, P);
    return ['scrypt', N, R, P, salt.toString('base64'), key.toString('base64')].join('$');
}
export async function verifyPassword(password, stored) {
    const [scheme, n, r, p, salt, key] = stored.split('$');
    if (scheme !== 'scrypt' || !salt || !key)
        return false;
    const expected = Buffer.from(key, 'base64');
    const actual = await derive(password, Buffer.from(salt, 'base64'), Number(n), Number(r), Number(p));
    return actual.length === expected.length && timingSafeEqual(actual, expected);
}
let dummy;
export async function burnPasswordCheck(password) {
    dummy ??= hashPassword('where2open-timing-guard');
    await verifyPassword(password, await dummy);
}
//# sourceMappingURL=password.js.map