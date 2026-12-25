import { FACTOR_KEYS } from '@where2open/scoring';
import { lookup } from './facts.js';
import { mentionedFactor, mentionedSite } from './intent.js';
const LABEL = {
    population: 'Population',
    target: 'Target customers',
    competition: 'Competition',
    accessibility: 'Accessibility',
    facilities: 'Commercial facilities',
};
const REASON = {
    'no-data': 'the required data is not loaded',
    'no-types-configured': 'this business type has no place types defined for it',
    'thin-coverage': 'too few places of the relevant kinds are mapped in OpenStreetMap',
    'no-variation': 'the city data has too little variation to scale it',
    'no-reference': 'no city reference could be computed',
};
const SUITABILITY_ONLY = 'This is a location suitability score from open data, not a prediction of sales, profit or success.';
class Reader {
    facts;
    cited = new Set();
    constructor(facts) {
        this.facts = facts;
    }
    get(path) {
        this.cited.add(path);
        return lookup(this.facts, path);
    }
}
const fmt = (n) => n.toLocaleString('en-US');
function evidence(r, site, key) {
    const base = `sites.${site}.factors.${key}`;
    const radius = r.get(`sites.${site}.radiusM`);
    switch (key) {
        case 'population':
            return `about ${fmt(r.get(`${base}.raw`))} residents within ${radius} m (WorldPop 2020 estimate, not foot traffic)`;
        case 'target':
            return `${fmt(r.get(`${base}.raw`))} customer-magnet places within ${radius} m`;
        case 'competition':
            return `${fmt(r.get(`${base}.raw`))} mapped competitors within ${radius} m`;
        case 'facilities':
            return `${fmt(r.get(`${base}.raw`))} mapped commercial places within ${radius} m`;
        case 'accessibility': {
            const raw = r.get(`${base}.raw`);
            const parts = [];
            if (raw.roadM !== null)
                parts.push(`nearest major road ${raw.roadM} m away`);
            else
                parts.push('no mapped major road within 500 m');
            if (raw.roadKm !== null)
                parts.push(`${raw.roadKm} km of major road within ${radius} m`);
            if (raw.bus !== null)
                parts.push(`${raw.bus} mapped bus stops within ${radius} m`);
            return parts.join(', ');
        }
    }
}
function factorLine(r, site, key) {
    const base = `sites.${site}.factors.${key}`;
    const f = r.get(base);
    if (f.status === 'missing') {
        return `• **${LABEL[key]}**: left out, because ${REASON[f.missingReason ?? 'no-data']}. The other weights were re-normalized.`;
    }
    r.get(`${base}.score`);
    r.get(`${base}.weight`);
    const flag = f.flags.includes('none-mapped')
        ? ' None are mapped, which can mean untapped demand or no demand, so it scores low on purpose.'
        : f.flags.includes('crowded')
            ? ' That is well above the city busy level.'
            : '';
    return `• **${LABEL[key]}** ${f.score}/100 (weight ${f.weight}%): ${evidence(r, site, key)}.${flag}`;
}
function scoredKeys(r, site) {
    return FACTOR_KEYS.filter((k) => r.get(`sites.${site}.factors.${k}.status`) === 'ok');
}
function pickSite(r, facts, question) {
    const named = mentionedSite(question, facts.sites.length);
    if (named !== null)
        return named;
    if (facts.comparison?.leaderLabel)
        return facts.sites.findIndex((s) => s.label === facts.comparison.leaderLabel);
    return 0;
}
export class RuleBasedProvider {
    async explain({ facts, question, intent }) {
        const r = new Reader(facts);
        const answer = this.compose(r, facts, question, intent);
        const caveats = [SUITABILITY_ONLY, 'OpenStreetMap coverage is uneven: a mapped place is not proof it is open, and a missing place is not proof nothing is there.'];
        if (intent !== 'help' && intent !== 'unsupported' && intent !== 'run_info')
            caveats.push('Population is a modelled estimate of residents, not a live count.');
        return { answer, citedFields: [...r.cited], caveats };
    }
    compose(r, facts, question, intent) {
        switch (intent) {
            case 'explain':
                return this.explainSite(r, facts, pickSite(r, facts, question));
            case 'weak_factor':
                return this.explainFactor(r, facts, pickSite(r, facts, question), mentionedFactor(question));
            case 'compare':
                return facts.sites.length > 1 ? this.compare(r, facts) : this.explainSite(r, facts, 0);
            case 'what_if':
                return this.whatIf(r, facts, question);
            case 'competitors':
                return this.competitors(r, facts, pickSite(r, facts, question));
            case 'limitations':
                return this.limitations(r, facts);
            case 'run_info':
                return this.runInfo(r, facts);
            case 'unsupported':
                return 'I can only explain the analyses you selected. Where2Open has no rent, price, sales or profit data, so I cannot judge budgets, returns or where to open. Ask me why a site scores as it does, to compare sites, about competitors, or about the data limits.';
            default:
                return 'I explain the analyses you selected, using only their stored numbers. Try:\n• **Why does Site A score that way?**\n• **Why is Site A better than Site B?**\n• **Why is competition low?**\n• **Who are the competitors?**\n• **What if population mattered more?**\n• **How reliable is this data?**\nI am a rule-based assistant, not a language model.';
        }
    }
    explainSite(r, facts, i) {
        const s = `sites.${i}`;
        const label = r.get(`${s}.label`);
        const khan = r.get(`${s}.khan`);
        const total = r.get(`${s}.total`);
        const head = `**${label}**${khan ? ` (${khan})` : ''}: ${total === null ? 'no score, because no factor had usable data' : `suitability ${total}/100`}, ${r.get(`${s}.confidence`)} confidence, ${r.get(`${s}.radiusM`)} m radius.`;
        const lines = FACTOR_KEYS.map((k) => factorLine(r, i, k));
        const scored = scoredKeys(r, i).sort((a, b) => (r.get(`${s}.factors.${b}.score`)) - (r.get(`${s}.factors.${a}.score`)));
        let summary = '';
        if (scored.length >= 2) {
            const best = scored[0];
            const worst = scored[scored.length - 1];
            summary = `\n\nStrongest: ${LABEL[best]} (${r.get(`${s}.factors.${best}.score`)}/100). Weakest: ${LABEL[worst]} (${r.get(`${s}.factors.${worst}.score`)}/100).`;
        }
        return `${head}\n${lines.join('\n')}${summary}\n\n${SUITABILITY_ONLY}`;
    }
    explainFactor(r, facts, i, named) {
        const s = `sites.${i}`;
        const label = r.get(`${s}.label`);
        const scored = scoredKeys(r, i);
        const key = named ?? scored.sort((a, b) => r.get(`${s}.factors.${a}.score`) - r.get(`${s}.factors.${b}.score`))[0];
        if (!key)
            return `${label} has no scored factors, so there is nothing to explain.`;
        const line = factorLine(r, i, key);
        const method = {
            population: 'Population is scaled on a log scale between fixed lower and upper residents for the chosen radius.',
            target: 'Target customers counts places that bring your kind of customer, scaled against the inhabited parts of Phnom Penh.',
            competition: 'Competition is an inverted U: no competitors and heavy saturation both score lower than a busy but not crowded area.',
            accessibility: 'Accessibility averages the nearest major road (class and distance), the length of major road nearby and the mapped bus stops.',
            facilities: 'Commercial facilities counts mapped shops, food, services, offices, health and hotels, scaled against the city.',
        };
        return `For **${label}**:\n${line}\n\n${method[key]}`;
    }
    compare(r, facts) {
        const cmp = facts.comparison;
        const ranking = cmp.ranking.map((row, i) => {
            const total = r.get(`comparison.ranking.${i}.total`);
            const gap = r.get(`comparison.ranking.${i}.gapToLeader`);
            return `• **${r.get(`comparison.ranking.${i}.label`)}**: ${total === null ? 'no score' : `${total}/100`}${gap ? ` (${gap} behind the leader)` : ''}`;
        });
        const lines = ['Ranked by suitability, best first:', ...ranking];
        const leader = r.get('comparison.leaderLabel');
        if (leader) {
            const second = cmp.ranking[1].label;
            const ahead = [];
            const behind = [];
            for (const k of FACTOR_KEYS) {
                const d = r.get(`comparison.leaderVsSecond.${k}`);
                if (d === null || d === 0)
                    continue;
                (d > 0 ? ahead : behind).push(`${LABEL[k]} (${Math.abs(d)})`);
            }
            const gap = r.get('comparison.gapToSecond');
            lines.push('', `${leader} is ${gap === null ? 'ahead of' : `${gap} points ahead of`} ${second}.` +
                (ahead.length ? ` It scores higher on ${ahead.join(', ')}.` : '') +
                (behind.length ? ` It scores lower on ${behind.join(', ')}.` : ''));
        }
        cmp.notes.forEach((_, i) => lines.push(r.get(`comparison.notes.${i}`)));
        return lines.join('\n');
    }
    whatIf(r, facts, question) {
        const named = mentionedFactor(question);
        const weights = FACTOR_KEYS.map((k) => `${LABEL[k]} ${r.get(`sites.0.factors.${k}.weight`)}%`).join(', ');
        const head = `The total is the weighted average of the five factor scores. Current weights: ${weights}.`;
        if (facts.sites.length < 2) {
            const key = named ?? 'population';
            const score = r.get(`sites.0.factors.${key}.score`);
            return `${head}\n\n${score === null ? `${LABEL[key]} has no data here, so changing its weight changes nothing.` : `For ${r.get('sites.0.label')}, ${LABEL[key]} scores ${score}/100, so giving it more weight pulls the total ${score >= (r.get('sites.0.total') ?? 0) ? 'up' : 'down'}.`}\n\nMove the weight sliders to see exact totals. Slider results are what-if only and are not saved.`;
        }
        const keys = named ? [named] : FACTOR_KEYS;
        const lines = [];
        for (const k of keys) {
            const d = r.get(`comparison.leaderVsSecond.${k}`);
            const lead = r.get('comparison.ranking.0.label');
            const second = r.get('comparison.ranking.1.label');
            if (d === null)
                lines.push(`• ${LABEL[k]}: not scored for one of them, so it cannot shift the ranking.`);
            else if (d === 0)
                lines.push(`• ${LABEL[k]}: ${lead} and ${second} score the same, so its weight does not separate them.`);
            else
                lines.push(`• ${LABEL[k]}: more weight favours ${d > 0 ? lead : second} (the gap is ${Math.abs(d)} points).`);
        }
        return `${head}\n\n${lines.join('\n')}\n\nMove the weight sliders to see exact totals. Slider results are what-if only and are not saved.`;
    }
    competitors(r, facts, i) {
        const s = `sites.${i}`;
        const label = r.get(`${s}.label`);
        const radius = r.get(`${s}.radiusM`);
        const f = r.get(`${s}.factors.competition`);
        if (f.status === 'missing')
            return `Competition could not be scored for ${label}, so I have no reliable competitor count.`;
        r.get(`${s}.factors.competition.raw`);
        const nearest = facts.sites[i].competitors;
        if (!f.raw) {
            return `No competitors are mapped within ${radius} m of **${label}**. That can mean untapped demand or a place OpenStreetMap has not mapped. Visit and look.`;
        }
        const names = nearest.map((c, n) => `${r.get(`${s}.competitors.${n}.name`) ?? 'unnamed place'} ${r.get(`${s}.competitors.${n}.distanceM`)} m`);
        return `Around **${label}** there are **${fmt(f.raw)}** mapped competitors within ${radius} m. Nearest: ${names.join('; ')}.`;
    }
    runInfo(r, facts) {
        if (!facts.run)
            return 'This question needs the details of an analysis run, which are not available here.';
        const run = facts.run;
        const lines = [];
        const radius = r.get('run.radiusM');
        const cellM = r.get('run.cellM');
        const accessM = r.get('run.accessM');
        if (run.cells) {
            lines.push(`**${r.get('run.name')}** laid a grid of ${cellM} m squares over the chosen area: ${fmt(r.get('run.cells.total'))} squares in all. ` +
                `${fmt(r.get('run.cells.water'))} were dropped because their centre is on water and ${fmt(r.get('run.cells.noRoad'))} because no major road is mapped within ${accessM} m, ` +
                `which left ${fmt(r.get('run.cells.kept'))} usable sites. ${fmt(r.get('run.cells.scored'))} of them had enough data to be scored${radius ? ` within ${radius} m` : ''}.`);
        }
        else {
            lines.push(`**${r.get('run.name')}** has no stored grid details.`);
        }
        if (run.topSites !== null)
            lines.push(`The best ${r.get('run.topSites')} sites that are at least ${r.get('run.spacingM')} m apart were kept and analysed in full.`);
        if (run.weights) {
            const parts = FACTOR_KEYS.map((k) => `${LABEL[k]} ${r.get(`run.weights.${k}`)}%`);
            lines.push(`Every site was scored with these weights: ${parts.join(', ')}. The weights belong to the business type and are not tuned to your sales.`);
        }
        if (run.coverage)
            lines.push(`Data coverage for the area was rated **${r.get('run.coverage')}**.`);
        if (run.existing) {
            const e = 'run.existing';
            const score = r.get(`${e}.score`);
            lines.push(`Your own location scored ${score === null ? 'no score' : `${score}/100`}. ` +
                `${r.get(`${e}.betterAlternatives`)} of the best sites nearby scored higher${run.existing.bestAlternativeScore !== null ? ` (the best scored ${r.get(`${e}.bestAlternativeScore`)})` : ''}.`);
        }
        if (run.description)
            lines.push(`You described this business as: "${r.get('run.description')}" (your own words, not open data).`);
        if (run.datasets.length)
            lines.push(`Open datasets used: ${run.datasets.map((_, i) => r.get(`run.datasets.${i}`)).join(', ')}.`);
        return lines.join('\n\n');
    }
    limitations(r, facts) {
        const lines = ['What to keep in mind about this analysis:'];
        facts.sites.forEach((site, i) => {
            site.warnings.forEach((_, n) => lines.push(`• ${r.get(`sites.${i}.warnings.${n}.message`)}`));
        });
        const unique = [...new Set(lines)];
        const sources = facts.provenance.map((p, i) => {
            const lim = r.get(`provenance.${i}.limitations`);
            return `• ${r.get(`provenance.${i}.dataset`)}: ${r.get(`provenance.${i}.source`)}, ${r.get(`provenance.${i}.licence`)}, retrieved ${r.get(`provenance.${i}.retrievedAt`)}.${lim ? ` ${lim}` : ''}`;
        });
        return `${unique.join('\n')}\n\nData used:\n${sources.join('\n')}`;
    }
}
//# sourceMappingURL=rule-based.provider.js.map