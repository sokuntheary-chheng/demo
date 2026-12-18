'use client';

import { ANALYST_QUESTION_MAX, analystQuestionSchema } from '@where2open/contracts';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { ApiRequestError } from '../../lib/api';
import { useAskAdvisor } from '../../lib/queries';
import { parseRichText } from '../../lib/richtext';
import type { ExplainResult } from '../../lib/types';
import { Badge, ErrorBox, Section, Spinner } from '../ui';

const SUGGESTIONS = ['s1', 's2', 's3', 's4', 's5', 's6'] as const;

interface Props {
  analysisIds: string[];
  /** Names shown to the user for each chosen site, in the same order as analysisIds. */
  names: string[];
  runId: string;
  /** Shows a header that opens and closes the panel. */
  collapsible?: boolean;
  defaultOpen?: boolean;
}

/**
 * The advisor answers only from the numbers stored for these sites and for the run. It shows which fields it used and
 * says so when the data cannot answer. It never sees a price, rent or sales figure, because none is stored.
 */
export default function AdvisorPanel({ analysisIds, names, runId, collapsible = false, defaultOpen = true }: Props) {
  const t = useTranslations('Advisor');
  const ask = useAskAdvisor();
  const [open, setOpen] = useState(defaultOpen);
  const [question, setQuestion] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [answer, setAnswer] = useState<{ data: ExplainResult; question: string } | null>(null);
  const key = analysisIds.join('|');

  useEffect(() => {
    setAnswer(null);
    setError(null);
  }, [key]);

  async function submit(text: string) {
    const parsed = analystQuestionSchema.safeParse(text);
    if (!parsed.success) {
      setError(t('questionInvalid', { max: ANALYST_QUESTION_MAX }));
      return;
    }
    setError(null);
    try {
      const data = await ask.mutateAsync({ analysisIds, question: parsed.data, runId });
      setAnswer({ data, question: parsed.data });
    } catch (e) {
      setError(e instanceof ApiRequestError && e.status === 429 ? t('tooMany') : t('failed'));
    }
  }

  if (analysisIds.length === 0) return null;

  const scope = t('scope', { names: names.map((n, i) => (names.length > 1 ? `${'ABC'[i]} = ${n}` : n)).join(', ') });

  const content = (
    <>
      <p className={collapsible ? 'text-xs text-muted' : 'text-ink-soft'}>{t('intro')}</p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit(question);
        }}
        noValidate
        className="mt-3"
      >
        <p className="mb-2">
          <span className="inline-block max-w-full truncate rounded-full bg-brand-soft px-3 py-1 text-xs font-semibold text-brand-dark">
            {scope}
          </span>
        </p>
        <label htmlFor="advisor-question" className="mb-1 block text-xs font-semibold text-ink-soft">
          {t('yourQuestion')}
        </label>
        <textarea
          id="advisor-question"
          rows={2}
          maxLength={ANALYST_QUESTION_MAX}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder={t('placeholder')}
          aria-invalid={error && !ask.isError ? true : undefined}
          className="w-full rounded-lg border border-line px-3 py-2"
        />
        <button
          type="submit"
          disabled={ask.isPending}
          className="mt-2 rounded-lg bg-brand px-4 py-2 font-semibold text-white hover:bg-brand-dark disabled:opacity-60"
        >
          {t('submit')}
        </button>
      </form>
      <ul
        className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-2 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0"
        aria-label={t('suggestionsLabel')}
      >
        {SUGGESTIONS.map((s) => {
          const text = t(`suggestions.${s}`);
          return (
            <li key={s} className="shrink-0">

              <button
                type="button"
                onClick={() => {
                  setQuestion(text);
                  void submit(text);
                }}
                className="rounded-full border border-line bg-surface px-3 py-1 text-xs hover:bg-brand-soft"
              >
                {text}
              </button>
            </li>
          );
        })}
      </ul>

      {ask.isPending && (
        <div className="mt-3">
          <Spinner label={t('reading')} />
        </div>
      )}
      {error && (
        <div className="mt-3">
          <ErrorBox message={error} />
        </div>
      )}
      {answer && (
        <div className="mt-4 rounded-lg border border-line bg-canvas p-3" aria-live="polite">
          <p className="mb-2 text-xs text-muted">{t('youAsked', { question: answer.question })}</p>
          <div className="space-y-1">
            {parseRichText(answer.data.answer).map((b, i) => (
              <p key={i} className={b.kind === 'li' ? 'ml-4 list-item list-disc' : ''}>
                {b.inlines.map((part, j) =>
                  part.bold ? <strong key={j}>{part.text}</strong> : <span key={j}>{part.text}</span>,
                )}
              </p>
            ))}
          </div>
          <details className="mt-3 text-xs text-ink-soft">
            <summary className="cursor-pointer font-semibold">
              {t('cited', { count: answer.data.citedFields.length })}
            </summary>
            {answer.data.citedFields.length ? (
              <ul className="mt-1 flex flex-wrap gap-1">
                {answer.data.citedFields.map((f) => (
                  <li key={f}>
                    <code className="rounded bg-surface px-1.5 py-0.5">{f}</code>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-muted">{t('citedNone')}</p>
            )}
          </details>
          <ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-muted">
            {answer.data.caveats.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-muted">
            {answer.data.provider === 'llm' ? t('providerLlm') : t('providerRules')}
          </p>
        </div>
      )}
    </>
  );

  if (!collapsible) {
    return (
      <Section title={t('title')} aside={<Badge tone="teal">{t('badge')}</Badge>}>
        {content}
      </Section>
    );
  }

  return (
    <section aria-labelledby="advisor-title" className="rounded-xl border border-line bg-surface">
      <div className="flex items-center gap-2 p-3">
        <div className="min-w-0 flex-1">
          <h2 id="advisor-title" className="text-sm font-bold uppercase tracking-wide text-ink-soft">
            <button
              type="button"
              aria-expanded={open}
              aria-controls="advisor-body"
              onClick={() => setOpen((v) => !v)}
              className="flex items-center gap-2 text-left uppercase"
            >
              {t('title')}
              <svg
                aria-hidden
                viewBox="0 0 20 20"
                width="14"
                height="14"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className={open ? 'rotate-180' : ''}
              >
                <path d="m5 8 5 5 5-5" />
              </svg>
            </button>
          </h2>
          {!open && <p className="mt-0.5 truncate text-xs text-muted">{scope}</p>}
        </div>
        <Badge tone="teal">{t('badge')}</Badge>
      </div>
      {open && (
        <div id="advisor-body" className="border-t border-line p-4">
          {content}
        </div>
      )}
    </section>
  );
}
