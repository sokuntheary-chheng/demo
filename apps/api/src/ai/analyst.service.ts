import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { advisorRequestSchema, analystRequestSchema, type DraftInputs, type RunSummary } from '@where2open/contracts';
import type { AnalysisResult } from '../analysis/analysis.types.js';
import { GuestWorkspaceService } from '../analysis/guest-workspace.service.js';
import { ApiError } from '../common/api-error.js';
import { parseOrThrow } from '../common/zod.js';
import { checkCompatible } from '../comparison/compare.js';
import { ACCESS_M } from '../candidates/candidates.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { DEFAULT_CELL_M, MIN_SITE_SPACING_M } from '@where2open/contracts';
import { buildFacts, type RunFacts } from './facts.js';
import { classify, type Intent } from './intent.js';
import { LlmProvider } from './llm.provider.js';
import { RuleBasedProvider, type AnalystProvider } from './rule-based.provider.js';

const NOT_AVAILABLE = 'This information is not available in the current dataset.';

export interface ExplainResponse {
  answer: string;
  citedFields: string[];
  caveats: string[];
  provider: 'rules' | 'llm';
  intent: Intent;
  fallback: { from: 'llm'; reason: string } | null;
}

@Injectable()
export class AnalystService {
  private readonly logger = new Logger(AnalystService.name);
  private readonly rules: AnalystProvider = new RuleBasedProvider();
  private llm: AnalystProvider | null;

  constructor(
    private readonly workspace: GuestWorkspaceService,
    private readonly prisma: PrismaService,
    config: ConfigService,
  ) {
    this.llm = AnalystService.buildLlm(config, this.logger);
  }

  private static buildLlm(config: ConfigService, logger: Logger): AnalystProvider | null {
    if (config.get<string>('AI_PROVIDER') !== 'llm') return null;
    const baseUrl = config.get<string>('LLM_BASE_URL');
    const model = config.get<string>('LLM_MODEL');
    if (!baseUrl || !model) {
      logger.warn('AI_PROVIDER=llm but LLM_BASE_URL or LLM_MODEL is missing; using the rule-based analyst.');
      return null;
    }
    return new LlmProvider({
      baseUrl,
      model,
      apiKey: config.get<string>('LLM_API_KEY'),
      timeoutMs: Number(config.get<string>('LLM_TIMEOUT_MS') ?? 8000),
    });
  }

  /** Test seam: replaces the LLM provider. */
  useLlm(provider: AnalystProvider | null) {
    this.llm = provider;
  }

  async explain(body: unknown): Promise<ExplainResponse> {
    const req = parseOrThrow(analystRequestSchema, body);
    const stored = await this.workspace.findMany(req.analysisIds);
    return this.answer(req.analysisIds, stored, req.question);
  }

  /**
   * The advisor for a signed-in user's own analyses. It reads only that user's stored numbers (and, when asked about a
   * run, what the run stored about itself) and says so plainly when the data cannot answer.
   */
  async explainForUser(userId: string, body: unknown): Promise<ExplainResponse> {
    const req = parseOrThrow(advisorRequestSchema, body);
    const stored = await this.workspace.findManyForUser(req.analysisIds, userId);
    const run = req.runId ? await this.runFacts(userId, req.runId) : undefined;
    const out = await this.answer(req.analysisIds, stored, req.question, run);
    return out.intent === 'unsupported' ? { ...out, answer: `${NOT_AVAILABLE} ${out.answer}` } : out;
  }

  private async runFacts(userId: string, runId: string): Promise<RunFacts> {
    const run = await this.prisma.analysisRun.findFirst({
      where: { id: runId, userId, deletedAt: null },
      select: { name: true, kind: true, status: true, summary: true, inputs: true, business: { select: { description: true } } },
    });
    if (!run) throw new ApiError(404, 'run_not_found', 'Analysis not found.');
    const summary = run.summary as RunSummary;
    const inputs = run.inputs as DraftInputs;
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

  private async answer(
    ids: string[],
    stored: Array<{ result: AnalysisResult }>,
    question: string,
    run?: RunFacts,
  ): Promise<ExplainResponse> {
    const missing = ids.filter((id) => !stored.some((s) => s.result.id === id));
    if (missing.length) throw new ApiError(404, 'analysis_not_found', 'Some analyses were not found.', { missing });

    const analyses = ids.map((id) => stored.find((s) => s.result.id === id)!.result);
    const compat = checkCompatible(analyses);
    if (!compat.ok) throw new ApiError(422, compat.code, compat.message);

    const facts = buildFacts(analyses, run);
    const input = { facts, question, intent: classify(question, analyses.length, run !== undefined) };

    if (this.llm && input.intent !== 'help' && input.intent !== 'unsupported') {
      try {
        const out = await this.llm.explain(input);
        return { ...out, provider: 'llm', intent: input.intent, fallback: null };
      } catch (error) {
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
}
