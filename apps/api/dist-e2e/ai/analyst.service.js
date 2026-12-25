var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var AnalystService_1;
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { advisorRequestSchema, analystRequestSchema } from '@where2open/contracts';
import { GuestWorkspaceService } from '../analysis/guest-workspace.service.js';
import { ApiError } from '../common/api-error.js';
import { parseOrThrow } from '../common/zod.js';
import { checkCompatible } from '../comparison/compare.js';
import { ACCESS_M } from '../candidates/candidates.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { DEFAULT_CELL_M, MIN_SITE_SPACING_M } from '@where2open/contracts';
import { buildFacts } from './facts.js';
import { classify } from './intent.js';
import { LlmProvider } from './llm.provider.js';
import { RuleBasedProvider } from './rule-based.provider.js';
const NOT_AVAILABLE = 'This information is not available in the current dataset.';
let AnalystService = AnalystService_1 = class AnalystService {
    workspace;
    prisma;
    logger = new Logger(AnalystService_1.name);
    rules = new RuleBasedProvider();
    llm;
    constructor(workspace, prisma, config) {
        this.workspace = workspace;
        this.prisma = prisma;
        this.llm = AnalystService_1.buildLlm(config, this.logger);
    }
    static buildLlm(config, logger) {
        if (config.get('AI_PROVIDER') !== 'llm')
            return null;
        const baseUrl = config.get('LLM_BASE_URL');
        const model = config.get('LLM_MODEL');
        if (!baseUrl || !model) {
            logger.warn('AI_PROVIDER=llm but LLM_BASE_URL or LLM_MODEL is missing; using the rule-based analyst.');
            return null;
        }
        return new LlmProvider({
            baseUrl,
            model,
            apiKey: config.get('LLM_API_KEY'),
            timeoutMs: Number(config.get('LLM_TIMEOUT_MS') ?? 8000),
        });
    }
    useLlm(provider) {
        this.llm = provider;
    }
    async explain(body) {
        const req = parseOrThrow(analystRequestSchema, body);
        const stored = await this.workspace.findMany(req.analysisIds);
        return this.answer(req.analysisIds, stored, req.question);
    }
    async explainForUser(userId, body) {
        const req = parseOrThrow(advisorRequestSchema, body);
        const stored = await this.workspace.findManyForUser(req.analysisIds, userId);
        const run = req.runId ? await this.runFacts(userId, req.runId) : undefined;
        const out = await this.answer(req.analysisIds, stored, req.question, run);
        return out.intent === 'unsupported' ? { ...out, answer: `${NOT_AVAILABLE} ${out.answer}` } : out;
    }
    async runFacts(userId, runId) {
        const run = await this.prisma.analysisRun.findFirst({
            where: { id: runId, userId, deletedAt: null },
            select: { name: true, kind: true, status: true, summary: true, inputs: true, business: { select: { description: true } } },
        });
        if (!run)
            throw new ApiError(404, 'run_not_found', 'Analysis not found.');
        const summary = run.summary;
        const inputs = run.inputs;
        const cells = summary.cells;
        return {
            name: run.name,
            description: run.business.description?.trim() || null,
            kind: run.kind === 'evaluate' ? 'evaluate' : 'search',
            radiusM: summary.radiusM ?? inputs.preferences?.radiusM ?? null,
            cellM: DEFAULT_CELL_M,
            accessM: ACCESS_M,
            spacingM: MIN_SITE_SPACING_M,
            cells: cells ? { total: cells.total, water: cells.water, noRoad: cells.noRoad, kept: cells.kept, scored: cells.scored } : null,
            topSites: summary.top ?? null,
            coverage: summary.coverage ?? null,
            weights: summary.weights ?? null,
            datasets: summary.datasets ?? [],
            existing: summary.existing
                ? {
                    score: summary.existing.score,
                    residents: summary.existing.residents,
                    competitors: summary.existing.competitors,
                    competitorsPer10k: summary.existing.competitorsPer10k,
                    betterAlternatives: summary.existing.betterAlternatives,
                    bestAlternativeScore: summary.existing.bestAlternativeScore,
                }
                : null,
        };
    }
    async answer(ids, stored, question, run) {
        const missing = ids.filter((id) => !stored.some((s) => s.result.id === id));
        if (missing.length)
            throw new ApiError(404, 'analysis_not_found', 'Some analyses were not found.', { missing });
        const analyses = ids.map((id) => stored.find((s) => s.result.id === id).result);
        const compat = checkCompatible(analyses);
        if (!compat.ok)
            throw new ApiError(422, compat.code, compat.message);
        const facts = buildFacts(analyses, run);
        const input = { facts, question, intent: classify(question, analyses.length, run !== undefined) };
        if (this.llm && input.intent !== 'help' && input.intent !== 'unsupported') {
            try {
                const out = await this.llm.explain(input);
                return { ...out, provider: 'llm', intent: input.intent, fallback: null };
            }
            catch (error) {
                const reason = error instanceof Error ? error.message : String(error);
                this.logger.warn(`LLM answer rejected, using rules: ${reason}`);
                const out = await this.rules.explain(input);
                return {
                    ...out,
                    provider: 'rules',
                    intent: input.intent,
                    fallback: { from: 'llm', reason: reason.slice(0, 200) },
                };
            }
        }
        const out = await this.rules.explain(input);
        return { ...out, provider: 'rules', intent: input.intent, fallback: null };
    }
};
AnalystService = AnalystService_1 = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [GuestWorkspaceService,
        PrismaService,
        ConfigService])
], AnalystService);
export { AnalystService };
//# sourceMappingURL=analyst.service.js.map