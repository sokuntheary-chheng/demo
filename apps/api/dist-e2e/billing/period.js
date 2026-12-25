export const BILLING_TIME_ZONE = 'Asia/Phnom_Penh';
const OFFSET_MS = 7 * 60 * 60 * 1000;
export function periodOf(now) {
    const local = new Date(now.getTime() + OFFSET_MS);
    const start = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), 1) - OFFSET_MS);
    const end = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth() + 1, 1) - OFFSET_MS);
    return { start, end };
}
//# sourceMappingURL=period.js.map