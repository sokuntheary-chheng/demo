export function parseTrustProxy(value) {
    if (value === undefined || value.trim() === '' || value === 'false' || value === '0')
        return false;
    if (value === 'true')
        return true;
    const n = Number(value);
    return Number.isInteger(n) && n > 0 ? n : value;
}
//# sourceMappingURL=trust-proxy.js.map