import { FACTOR_KEYS } from '@where2open/scoring';
import { compareAnalyses } from '../comparison/compare.js';
const LETTERS = ['A', 'B', 'C', 'D'];
const COMPETITOR_LIMIT = 5;
function roundRaw(raw) {
    if (typeof raw === 'number')
        return Math.round(raw);
    if (raw && typeof raw === 'object') {
        const r = raw;
        return {
            roadM: r.roadM === null ? null : Math.round(r.roadM),
            roadKm: r.roadKm === null ? null : Math.round(r.roadKm * 10) / 10,
            bus: r.bus,
        };
    }
    return raw;
}
export function buildFacts(analyses, run) {
    const first = analyses[0];
    const sites = analyses.map((a, i) => ({
        label: `Site ${LETTERS[i]}`,
        analysisId: a.id,
        khan: a.khan?.name ?? null,
        radiusM: a.radiusM,
        total: a.total,
        confidence: a.confidence,
        factors: Object.fromEntries(FACTOR_KEYS.map((k) => {
            const f = a.factors[k];
            return [k, { score: f.score, status: f.status, weight: f.weight, raw: roundRaw(f.raw), flags: f.flags, missingReason: f.missingReason?.code ?? null }];
        })),
        missingFactors: a.missingFactors,
        competitors: a.context.competitors.slice(0, COMPETITOR_LIMIT).map((c) => ({ name: c.name, distanceM: c.distanceM })),
        warnings: a.warnings.map((w) => ({ code: w.code, message: w.message })),
    }));
    let comparison = null;
    if (analyses.length > 1) {
        const cmp = compareAnalyses(analyses);
        const label = (id) => sites.find((s) => s.analysisId === id).label;
        const [lead, second] = cmp.items;
        comparison = {
            ranking: cmp.items.map((i) => ({ label: label(i.analysisId), rank: i.rank, total: i.total, gapToLeader: i.gapToLeader })),
            leaderLabel: cmp.leaderAnalysisId ? label(cmp.leaderAnalysisId) : null,
            gapToSecond: cmp.gapToSecond,
            leaderVsSecond: Object.fromEntries(FACTOR_KEYS.map((k) => {
                const a = lead.factors[k].score;
                const b = second.factors[k].score;
                return [k, a !== null && b !== null ? a - b : null];
            })),
            notes: cmp.notes.map((n) => n.message),
        };
    }
    return {
        scoreScale: 100,
        businessType: first.businessType.name,
        modelVersion: first.modelVersion,
        sites,
        comparison,
        provenance: first.provenance,
        ...(run ? { run } : {}),
    };
}
export function lookup(facts, path) {
    let cur = facts;
    for (const part of path.split('.')) {
        if (cur === null || typeof cur !== 'object')
            return undefined;
        cur = cur[part];
    }
    return cur;
}
const NUMBER = /\d+(?:\.\d+)?/g;
export function numbersInFacts(facts) {
    const out = new Set();
    const walk = (v) => {
        if (typeof v === 'number') {
            const abs = Math.abs(v);
            out.add(String(abs));
            out.add(String(Math.round(abs)));
            out.add((Math.round(abs * 10) / 10).toString());
        }
        else if (typeof v === 'string') {
            for (const m of v.match(NUMBER) ?? [])
                out.add(String(Number(m)));
        }
        else if (Array.isArray(v))
            v.forEach(walk);
        else if (v && typeof v === 'object')
            Object.values(v).forEach(walk);
    };
    walk(facts);
    return out;
}
export function numbersInText(text) {
    return (text.replace(/(\d),(\d{3})/g, '$1$2').match(NUMBER) ?? []).map((m) => String(Number(m)));
}
export function ungroundedNumbers(text, facts) {
    const allowed = numbersInFacts(facts);
    return numbersInText(text).filter((n) => !allowed.has(n));
}
//# sourceMappingURL=facts.js.map