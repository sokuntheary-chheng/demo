import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { z } from 'zod';
import { GuestWorkspaceService } from '../analysis/guest-workspace.service.js';
import { ApiError } from '../common/api-error.js';
import { parseOrThrow } from '../common/zod.js';
import { checkCompatible } from '../comparison/compare.js';
import { buildFacts } from './facts.js';
import { classify, type Intent } from './intent.js';
import { LlmProvider } from './llm.provider.js';
import { RuleBasedProvider, type AnalystProvider } from './rule-based.provider.js';

const requestSchema = z.object({
  analysisIds: z.array(z.string().uuid()).min(1).max(4).refine((ids) => new Set(ids).size === ids.length, 'analysisIds must be unique'),
  question: z.string().trim().min(1).max(500),
});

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
    const req = parseOrThrow(requestSchema, body);
    const stored = await this.workspace.findMany(req.analysisIds);
    const missing = req.analysisIds.filter((id) => !stored.some((s) => s.result.id === id));
    if (missing.length) throw new ApiError(404, 'analysis_not_found', 'Some analyses were not found.', { missing });

    const analyses = req.analysisIds.map((id) => stored.find((s) => s.result.id === id)!.result);
    const compat = checkCompatible(analyses);
    if (!compat.ok) throw new ApiError(422, compat.code, compat.message);

    const facts = buildFacts(analyses);
    const input = { facts, question: req.question, intent: classify(req.question, analyses.length) };

    if (this.llm && input.intent !== 'help' && input.intent !== 'unsupported') {
      try {
        const out = await this.llm.explain(input);
        return { ...out, provider: 'llm', intent: input.intent, fallback: null };
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        this.logger.warn(`LLM answer rejected, using rules: ${reason}`);
        const out = await this.rules.explain(input);
        return { ...out, provider: 'rules', intent: input.intent, fallback: { from: 'llm', reason: reason.slice(0, 200) } };
      }
    }
    const out = await this.rules.explain(input);
    return { ...out, provider: 'rules', intent: input.intent, fallback: null };
  }
}
