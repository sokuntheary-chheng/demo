'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { ANALYST_QUESTION_MAX, analystQuestionSchema } from '@where2open/contracts';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { api, ApiRequestError } from '../lib/api';
import { fieldErrorText } from '../lib/form-errors';
import type { Translate } from '../lib/format';
import { parseRichText } from '../lib/richtext';
import type { Site } from '../lib/sites';
import type { ExplainResult } from '../lib/types';
import { Badge, EmptyState, ErrorBox, Section, Spinner } from './ui';

interface Props {
  scope: Site[];
}

const SUGGESTION_KEYS = ['s1', 's2', 's3', 's4', 's5', 's6'] as const;

const formSchema = z.object({ question: analystQuestionSchema });
type FormValues = z.infer<typeof formSchema>;

type State =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; data: ExplainResult; question: string }
  | { status: 'error'; message: string };

export default function AskPanel({ scope }: Props) {
  const t = useTranslations() as Translate;
  const [state, setState] = useState<State>({ status: 'idle' });
  const ids = scope.flatMap((s) => (s.result ? [s.result.id] : []));
  const {
    register,
    handleSubmit,
    setValue,
    getValues,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(formSchema), defaultValues: { question: '' } });
  const loading = state.status === 'loading';
  const questionError = fieldErrorText(t, errors.question, 'text', ANALYST_QUESTION_MAX);

  async function ask(question: string) {
    if (!ids.length) return;
    setState({ status: 'loading' });
    try {
      setState({ status: 'ready', data: await api.explain(ids, question), question });
    } catch (e) {
      setState({ status: 'error', message: e instanceof ApiRequestError ? e.message : t('Ask.failed') });
    }
  }

  const submit = handleSubmit((values) => ask(values.question));
  const askSuggestion = (text: string) => {
    setValue('question', text);
    void ask(text);
  };

  return (
    <div className="space-y-3">
      <Section title={t('Ask.title')}>
        {!ids.length ? (
          <EmptyState title={t('Ask.scoreFirstTitle')}>{t('Ask.scoreFirstBody')}</EmptyState>
        ) : (
          <>
            <p className="text-ink-soft">
              {t('Ask.asking', {
                scope: scope.map((s, i) => t('Ask.siteMap', { site: 'ABCD'[i], pin: s.letter })).join(', '),
              })}
            </p>
            <form onSubmit={submit} noValidate className="mt-3">
              <label htmlFor="question" className="mb-1 block text-xs font-semibold text-ink-soft">
                {t('Ask.yourQuestion')}
              </label>
              <textarea
                id="question"
                {...register('question')}
                maxLength={ANALYST_QUESTION_MAX}
                rows={2}
                placeholder={t('Ask.placeholder')}
                aria-invalid={!!questionError}
                aria-describedby={questionError ? 'question-error' : undefined}
                className="w-full rounded-lg border border-line px-3 py-2"
              />
              {questionError && (
                <p id="question-error" role="alert" className="mt-1 text-xs text-danger">
                  {questionError}
                </p>
              )}
              <button
                type="submit"
                disabled={loading}
                className="mt-2 rounded-lg bg-brand px-4 py-2 font-semibold text-white hover:bg-brand-dark disabled:opacity-60"
              >
                {t('Ask.submit')}
              </button>
            </form>
            <ul className="mt-3 flex flex-wrap gap-2" aria-label={t('Ask.suggestionsLabel')}>
              {SUGGESTION_KEYS.map((key) => {
                const text = t(`Ask.suggestions.${key}`);
                return (
                  <li key={key}>
                    <button
                      type="button"
                      onClick={() => askSuggestion(text)}
                      className="rounded-full border border-line bg-surface px-3 py-1 text-xs hover:bg-brand-soft"
                    >
                      {text}
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </Section>

      {loading && <Spinner label={t('Ask.reading')} />}
      {state.status === 'error' && <ErrorBox message={state.message} onRetry={() => void ask(getValues('question'))} />}
      {state.status === 'ready' && (
        <Section
          title={t('Ask.answer')}
          aside={
            <Badge tone={state.data.provider === 'llm' ? 'amber' : 'teal'}>
              {state.data.provider === 'llm' ? t('Ask.providerLlm') : t('Ask.providerRules')}
            </Badge>
          }
        >
          <p className="mb-2 text-xs text-muted">{t('Ask.youAsked', { question: state.question })}</p>
          <div className="space-y-1" aria-live="polite">
            {parseRichText(state.data.answer).map((b, i) => (
              <p key={i} className={b.kind === 'li' ? 'ml-4 list-item list-disc' : ''}>
                {b.inlines.map((part, j) =>
                  part.bold ? <strong key={j}>{part.text}</strong> : <span key={j}>{part.text}</span>,
                )}
              </p>
            ))}
          </div>
          {state.data.fallback && (
            <p className="mt-2 text-xs text-amber">{t('Ask.rejected', { reason: state.data.fallback.reason })}</p>
          )}
          <details className="mt-3 text-xs text-ink-soft">
            <summary className="cursor-pointer font-semibold">
              {t('Ask.cited', { count: state.data.citedFields.length })}
            </summary>
            {state.data.citedFields.length ? (
              <ul className="mt-1 flex flex-wrap gap-1">
                {state.data.citedFields.map((f) => (
                  <li key={f}>
                    <code className="rounded bg-canvas px-1.5 py-0.5">{f}</code>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-muted">{t('Ask.citedNone')}</p>
            )}
          </details>
          <ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-muted">
            {state.data.caveats.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}
