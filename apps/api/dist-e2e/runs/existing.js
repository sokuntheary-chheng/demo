export const STRONG_FROM = 65;
export const WEAK_BELOW = 45;
export function factorLists(scores) {
    const entries = Object.entries(scores);
    return {
        strengths: entries.filter(([, v]) => typeof v === 'number' && v >= STRONG_FROM).map(([k]) => k),
        weaknesses: entries.filter(([, v]) => typeof v === 'number' && v < WEAK_BELOW).map(([k]) => k),
    };
}
export function perTenThousand(competitors, residents) {
    if (competitors === null || residents === null || residents <= 0)
        return null;
    return Math.round((competitors / residents) * 10_000 * 10) / 10;
}
//# sourceMappingURL=existing.js.map