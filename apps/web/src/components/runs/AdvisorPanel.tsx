'use client';

import { ANALYST_QUESTION_MAX, analystQuestionSchema } from '@where2open/contracts';
import { useTranslations } from 'next-intl';
import { type FormEvent, type ReactNode, useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ApiRequestError } from '../../lib/api';
import { useAskAdvisor } from '../../lib/queries';
import { parseRichText } from '../../lib/richtext';
import type { ExplainResult } from '../../lib/types';
import ChatIcon from '../ChatIcon';
import { useCompare } from '../shell/CompareTray';
import Icon from '../shell/Icon';

const SUGGESTIONS = ['s1', 's2', 's3', 's4', 's5', 's6'] as const;
const SEEN_KEY = 'w2o-advisor-seen';
const BOT_BUBBLE = 'max-w-[92%] rounded-2xl rounded-tl-sm border border-line bg-surface px-3.5 py-2.5 text-sm text-ink-soft';

interface Props {
  analysisIds: string[];
  /** Names shown to the user for each chosen site, in the same order as analysisIds. */
  names: string[];
  runId: string;
  /** Shown instead of the chat when there is no stored analysis to ask about. */
  unavailable?: ReactNode;
}

interface Turn {
  question: string;
  answer: ExplainResult | null;
}

function readSeen(): boolean {
  try {
    return sessionStorage.getItem(SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

function markSeen(): void {
  try {
    sessionStorage.setItem(SEEN_KEY, '1');
  } catch {
    return;
  }
}

function Answer({ data }: { data: ExplainResult }) {
  const t = useTranslations('Advisor');
  return (
    <div className={BOT_BUBBLE}>
      <div className="space-y-1">
        {parseRichText(data.answer).map((b, i) => (
          <p key={i} className={b.kind === 'li' ? 'ml-4 list-item list-disc' : ''}>
            {b.inlines.map((part, j) => (part.bold ? <strong key={j}>{part.text}</strong> : <span key={j}>{part.text}</span>))}
          </p>
        ))}
      </div>
      <details className="mt-3 text-xs">
        <summary className="cursor-pointer font-semibold">{t('cited', { count: data.citedFields.length })}</summary>
        {data.citedFields.length ? (
          <ul className="mt-1 flex flex-wrap gap-1">
            {data.citedFields.map((f) => (
              <li key={f} className="min-w-0">
                <code className="break-all rounded bg-canvas px-1.5 py-0.5">{f}</code>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1 text-muted">{t('citedNone')}</p>
        )}
      </details>
      <ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-muted">
        {data.caveats.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-muted">{data.provider === 'llm' ? t('providerLlm') : t('providerRules')}</p>
    </div>
  );
}

/**
 * A floating chat. The advisor answers only from the numbers stored for these sites and for the run. It shows which
 * fields it used and says so when the data cannot answer. It never sees a price, rent or sales figure, because none is
 * stored.
 */
export default function AdvisorPanel({ analysisIds, names, runId, unavailable }: Props) {
  const t = useTranslations('Advisor');
  const ask = useAskAdvisor();
  const compare = useCompare();
  const titleId = useId();
  const panelId = useId();
  const inputId = useId();
  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);
  const [unseen, setUnseen] = useState(false);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [thread, setThread] = useState<Turn[]>([]);
  const panelRef = useRef<HTMLDivElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const conversation = useRef(0);
  const key = analysisIds.join('|');
  const waiting = thread.some((turn) => turn.answer === null);

  const restart = useCallback(() => {
    conversation.current += 1;
    setThread([]);
    setDraft('');
    setError(null);
  }, []);

  useEffect(restart, [key, restart]);

  useEffect(() => {
    setMounted(true);
    setUnseen(!readSeen());
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [thread, error, open]);

  const close = useCallback(() => {
    setOpen(false);
    launcherRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!open) return;
    panelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, close]);

  function toggle() {
    if (open) return close();
    setOpen(true);
    setUnseen(false);
    markSeen();
  }

  async function submit(text: string) {
    if (waiting) return;
    const parsed = analystQuestionSchema.safeParse(text);
    if (!parsed.success) {
      setError(t('questionInvalid', { max: ANALYST_QUESTION_MAX }));
      return;
    }
    const question = parsed.data;
    const current = conversation.current;
    setError(null);
    setDraft('');
    setThread((prev) => [...prev, { question, answer: null }]);
    try {
      const answer = await ask.mutateAsync({ analysisIds, question, runId });
      if (current !== conversation.current) return;
      setThread((prev) => prev.map((turn) => (turn.answer === null ? { question, answer } : turn)));
    } catch (e) {
      if (current !== conversation.current) return;
      setThread((prev) => prev.filter((turn) => turn.answer !== null));
      setDraft(question);
      setError(e instanceof ApiRequestError && e.status === 429 ? t('tooMany') : t('failed'));
    }
  }

  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submit(draft);
  }

  const ready = analysisIds.length > 0;
  if (!mounted || (!ready && !unavailable)) return null;

  const scope = t('scope', { names: names.map((n, i) => (names.length > 1 ? `${'ABC'[i]} = ${n}` : n)).join(', ') });
  const raised = compare.ids.length > 0;

  return createPortal(
    <aside
      aria-label={t('title')}
      className={`fixed right-4 z-[3100] flex flex-col items-end gap-3 sm:right-6 ${raised ? 'bottom-44 sm:bottom-24' : 'bottom-4 sm:bottom-6'}`}
    >
      {open && (
        <div
          ref={panelRef}
          id={panelId}
          role="dialog"
          aria-labelledby={titleId}
          tabIndex={-1}
          className={`flex w-[min(23.5rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl outline-none motion-safe:animate-[w2o-pop_0.18s_ease-out] ${
            raised ? 'h-[min(34rem,calc(100dvh-18rem))] sm:h-[min(34rem,calc(100dvh-13rem))]' : 'h-[min(34rem,calc(100dvh-7.5rem))]'
          }`}
        >
          <header className="flex items-center gap-3 bg-brand-dark px-4 py-3 text-white">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/15">
              <ChatIcon />
            </span>
            <div className="min-w-0 flex-1">
              <h2 id={titleId} className="truncate text-base font-bold">
                {t('title')}
              </h2>
              <p className="text-xs text-white/85">{t('badge')}</p>
            </div>
            {thread.length > 0 && (
              <button type="button" onClick={restart} className="min-h-11 rounded-lg px-2 text-xs font-semibold text-white/90 hover:bg-white/15">
                {t('restart')}
              </button>
            )}
            <button type="button" onClick={close} aria-label={t('close')} className="grid h-11 w-11 shrink-0 place-items-center rounded-lg hover:bg-white/15">
              <Icon name="close" size={20} />
            </button>
          </header>

          {names.length > 0 && (
            <p className="truncate border-b border-line bg-brand-soft px-4 py-1.5 text-xs font-semibold text-brand-dark">{scope}</p>
          )}

          <div role="log" aria-live="polite" tabIndex={0} className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-canvas p-4">
            <p className={BOT_BUBBLE}>{t('intro')}</p>
            {!ready && <div className={BOT_BUBBLE}>{unavailable}</div>}
            {thread.map((turn, i) => (
              <div key={i} className="space-y-3">
                <p className="ml-auto w-fit max-w-[88%] whitespace-pre-wrap break-words rounded-2xl rounded-tr-sm bg-brand px-3.5 py-2.5 text-sm font-medium text-white">
                  {turn.question}
                </p>
                {turn.answer ? (
                  <Answer data={turn.answer} />
                ) : (
                  <p role="status" aria-label={t('reading')} className="inline-flex gap-1 rounded-2xl rounded-tl-sm border border-line bg-surface px-3.5 py-3">
                    {[0, 1, 2].map((n) => (
                      <span key={n} aria-hidden style={{ animationDelay: `${n * 120}ms` }} className="h-2 w-2 rounded-full bg-muted motion-safe:animate-bounce" />
                    ))}
                  </p>
                )}
              </div>
            ))}
            {error && (
              <p role="alert" className="text-xs font-medium text-danger">
                {error}
              </p>
            )}
            <div ref={bottomRef} />
          </div>

          {ready && (
            <>
              <ul aria-label={t('suggestionsLabel')} className="flex max-h-[30%] flex-wrap gap-2 overflow-y-auto border-t border-line p-3">
                {SUGGESTIONS.map((s) => {
                  const text = t(`suggestions.${s}`);
                  return (
                    <li key={s}>
                      <button
                        type="button"
                        disabled={waiting}
                        onClick={() => void submit(text)}
                        className="rounded-full border border-brand px-3 py-1.5 text-left text-xs font-medium text-brand-dark hover:bg-brand-soft disabled:opacity-50 dark:text-brand"
                      >
                        {text}
                      </button>
                    </li>
                  );
                })}
              </ul>

              <form onSubmit={send} noValidate className="flex items-center gap-2 border-t border-line p-3">
                <label htmlFor={inputId} className="sr-only">
                  {t('yourQuestion')}
                </label>
                <input
                  id={inputId}
                  type="text"
                  value={draft}
                  maxLength={ANALYST_QUESTION_MAX}
                  autoComplete="off"
                  placeholder={t('placeholder')}
                  onChange={(e) => setDraft(e.target.value)}
                  className="min-h-11 min-w-0 flex-1 rounded-lg border border-line bg-canvas px-3 text-sm text-ink placeholder:text-muted"
                />
                <button
                  type="submit"
                  disabled={waiting}
                  className="min-h-11 shrink-0 rounded-lg bg-brand-dark px-4 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
                >
                  {t('submit')}
                </button>
              </form>
            </>
          )}
        </div>
      )}

      <button
        ref={launcherRef}
        type="button"
        onClick={toggle}
        aria-label={open ? t('close') : t('open')}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        className="relative grid h-14 w-14 place-items-center rounded-full bg-brand-dark text-white shadow-xl transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
      >
        {open ? <Icon name="close" size={24} /> : <ChatIcon />}
        {unseen && !open && (
          <>
            <span aria-hidden className="absolute -right-0.5 -top-0.5 h-5 w-5 rounded-full bg-danger opacity-70 motion-safe:animate-ping" />
            <span aria-hidden className="absolute -right-1 -top-1 grid h-5 w-5 place-items-center rounded-full border-2 border-surface bg-danger text-xs font-bold leading-none text-white">
              !
            </span>
          </>
        )}
      </button>
    </aside>,
    document.body,
  );
}
