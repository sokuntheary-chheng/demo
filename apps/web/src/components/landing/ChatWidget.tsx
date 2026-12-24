'use client';

import { useTranslations } from 'next-intl';
import { type FormEvent, useCallback, useEffect, useId, useRef, useState } from 'react';
import { Link } from '../../i18n/navigation';
import { AuthLink } from '../auth/AuthModalContext';
import Icon from '../shell/Icon';
import { MovingArrow } from './parts';
import {
  CHAT_ACTIONS,
  CHAT_FOLLOW_UPS,
  CHAT_MAX_LENGTH,
  CHAT_QUESTIONS,
  CHAT_START,
  checkChatInput,
  type ChatAction,
  type ChatKey,
  type ChatTurn,
} from './chat';

const SEEN_KEY = 'w2o-chat-seen';
const TEASER_DELAY_MS = 3500;
const TEASER_VISIBLE_MS = 10000;
const REPLY_DELAY_MS = 450;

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

function ChatIcon() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" width={26} height={26} fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 5h16v11H10l-4 4v-4H4zM8.5 10.5h.01M12 10.5h.01M15.5 10.5h.01" />
    </svg>
  );
}

function ActionLink({ action }: { action: ChatAction }) {
  const t = useTranslations('Chat.actions');
  const className = 'mt-2 inline-flex min-h-11 items-center gap-1.5 font-semibold text-brand hover:underline';
  if (action.type === 'register') {
    return (
      <AuthLink mode="register" className={className}>
        {t('register')}
        <MovingArrow size={14} />
      </AuthLink>
    );
  }
  return (
    <Link href={action.href} className={className}>
      {t(action.label)}
      <MovingArrow size={14} />
    </Link>
  );
}

export default function ChatWidget() {
  const t = useTranslations('Chat');
  const panelId = useId();
  const inputId = useId();
  const errorId = useId();
  const [open, setOpen] = useState(false);
  const [unseen, setUnseen] = useState(false);
  const [teaser, setTeaser] = useState(false);
  const [thread, setThread] = useState<ChatTurn[]>([]);
  const [waiting, setWaiting] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [draft, setDraft] = useState('');
  const [inputError, setInputError] = useState<'empty' | 'tooLong' | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const replyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (readSeen()) return;
    setUnseen(true);
    const show = setTimeout(() => setTeaser(true), TEASER_DELAY_MS);
    const hide = setTimeout(() => setTeaser(false), TEASER_DELAY_MS + TEASER_VISIBLE_MS);
    return () => {
      clearTimeout(show);
      clearTimeout(hide);
    };
  }, []);

  useEffect(() => () => {
    if (replyTimer.current) clearTimeout(replyTimer.current);
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end', behavior: 'smooth' });
  }, [thread, waiting, showAll, open]);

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
    setTeaser(false);
    setUnseen(false);
    markSeen();
  }

  function addTurn(turn: ChatTurn) {
    setThread((prev) => [...prev, turn]);
    setWaiting(true);
    setShowAll(false);
    replyTimer.current = setTimeout(() => setWaiting(false), REPLY_DELAY_MS);
  }

  function ask(key: ChatKey) {
    if (waiting) return;
    addTurn({ kind: 'faq', key });
  }

  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (waiting) return;
    const check = checkChatInput(draft);
    if (!check.ok) {
      setInputError(check.error);
      return;
    }
    setInputError(null);
    setDraft('');
    addTurn({ kind: 'text', text: check.text });
  }

  function restart() {
    if (replyTimer.current) clearTimeout(replyTimer.current);
    setThread([]);
    setWaiting(false);
    setShowAll(false);
    setDraft('');
    setInputError(null);
  }

  const askedKeys = thread.flatMap((turn) => (turn.kind === 'faq' ? [turn.key] : []));
  const lastTurn = thread[thread.length - 1];
  const last = lastTurn?.kind === 'faq' ? lastTurn.key : undefined;
  const unasked = (keys: readonly ChatKey[]) => keys.filter((k) => !askedKeys.includes(k));
  const allLeft = unasked(Object.keys(CHAT_QUESTIONS) as ChatKey[]);
  const suggested = showAll
    ? allLeft
    : unasked(last ? [...CHAT_FOLLOW_UPS[last], ...CHAT_START] : CHAT_START).slice(0, last ? 4 : CHAT_START.length);
  const canToggleAll = allLeft.length > suggested.length || showAll;

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col items-end gap-3 sm:bottom-6 sm:right-6">
      {open && (
        <div
          ref={panelRef}
          id={panelId}
          role="dialog"
          aria-label={t('title')}
          tabIndex={-1}
          className="flex h-[min(34rem,calc(100dvh-7.5rem))] w-[min(23.5rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl outline-none motion-safe:animate-[w2o-pop_0.18s_ease-out]"
        >
          <header className="flex items-center gap-3 bg-brand-dark px-4 py-3 text-white">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/15">
              <ChatIcon />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-base font-bold">{t('title')}</p>
              <p className="text-xs text-white/85">{t('status')}</p>
            </div>
            {thread.length > 0 && (
              <button
                type="button"
                onClick={restart}
                className="min-h-11 rounded-lg px-2 text-xs font-semibold text-white/90 hover:bg-white/15"
              >
                {t('restart')}
              </button>
            )}
            <button
              type="button"
              onClick={close}
              aria-label={t('close')}
              className="grid h-11 w-11 shrink-0 place-items-center rounded-lg hover:bg-white/15"
            >
              <Icon name="close" size={20} />
            </button>
          </header>

          <div role="log" aria-live="polite" className="flex-1 space-y-3 overflow-y-auto bg-canvas p-4">
            <p className="max-w-[88%] rounded-2xl rounded-tl-sm border border-line bg-surface px-3.5 py-2.5 text-sm text-ink-soft">
              {t('greeting')}
            </p>
            {thread.map((turn, i) => {
              const action = turn.kind === 'faq' ? CHAT_ACTIONS[turn.key] : undefined;
              return (
                <div key={`${turn.kind}-${i}`} className="space-y-3">
                  <p className="ml-auto max-w-[88%] whitespace-pre-wrap break-words rounded-2xl rounded-tr-sm bg-brand px-3.5 py-2.5 text-sm font-medium text-white">
                    {turn.kind === 'faq' ? t(`q.${turn.key}`) : turn.text}
                  </p>
                  {(i < thread.length - 1 || !waiting) && (
                    <div className="max-w-[92%] rounded-2xl rounded-tl-sm border border-line bg-surface px-3.5 py-2.5 text-sm text-ink-soft">
                      <p>{turn.kind === 'faq' ? t(`a.${turn.key}`) : t('demoReply')}</p>
                      {action && <ActionLink action={action} />}
                    </div>
                  )}
                </div>
              );
            })}
            {waiting && (
              <p
                role="status"
                aria-label={t('typing')}
                className="inline-flex gap-1 rounded-2xl rounded-tl-sm border border-line bg-surface px-3.5 py-3"
              >
                {[0, 1, 2].map((n) => (
                  <span
                    key={n}
                    aria-hidden
                    style={{ animationDelay: `${n * 120}ms` }}
                    className="h-2 w-2 rounded-full bg-muted motion-safe:animate-bounce"
                  />
                ))}
              </p>
            )}
            {!waiting && allLeft.length === 0 && (
              <p className="max-w-[92%] rounded-2xl rounded-tl-sm border border-line bg-surface px-3.5 py-2.5 text-sm text-ink-soft">
                {t('done')}
              </p>
            )}
            <div ref={bottomRef} />
          </div>

          {suggested.length > 0 && (
            <div className="max-h-[35%] overflow-y-auto border-t border-line bg-surface p-3">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">{t('prompt')}</p>
              <ul className="flex flex-wrap gap-2">
                {suggested.map((key) => (
                  <li key={key}>
                    <button
                      type="button"
                      disabled={waiting}
                      onClick={() => ask(key)}
                      className="min-h-11 rounded-full border border-brand px-3.5 py-2 text-left text-sm font-medium text-brand-dark hover:bg-brand-soft disabled:opacity-50 dark:text-brand"
                    >
                      {t(`q.${key}`)}
                    </button>
                  </li>
                ))}
                {canToggleAll && (
                  <li>
                    <button
                      type="button"
                      onClick={() => setShowAll((v) => !v)}
                      aria-pressed={showAll}
                      className="min-h-11 rounded-full px-3.5 py-2 text-sm font-semibold text-muted underline-offset-2 hover:underline"
                    >
                      {showAll ? t('fewer') : t('more')}
                    </button>
                  </li>
                )}
              </ul>
            </div>
          )}

          <form onSubmit={send} noValidate className="border-t border-line bg-surface p-3">
            <label htmlFor={inputId} className="sr-only">
              {t('inputLabel')}
            </label>
            <div className="flex items-center gap-2">
              <input
                id={inputId}
                type="text"
                value={draft}
                maxLength={CHAT_MAX_LENGTH}
                autoComplete="off"
                placeholder={t('placeholder')}
                aria-invalid={inputError ? true : undefined}
                aria-describedby={inputError ? errorId : undefined}
                onChange={(e) => {
                  setDraft(e.target.value);
                  if (inputError) setInputError(null);
                }}
                className="min-h-11 min-w-0 flex-1 rounded-lg border border-line bg-canvas px-3 text-sm text-ink placeholder:text-muted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand aria-[invalid=true]:border-danger"
              />
              <button
                type="submit"
                disabled={waiting}
                className="min-h-11 shrink-0 rounded-lg bg-brand-dark px-4 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
              >
                {t('send')}
              </button>
            </div>
            {inputError && (
              <p id={errorId} role="alert" className="mt-1.5 text-xs font-medium text-danger">
                {t(`error.${inputError}`)}
              </p>
            )}
          </form>
        </div>
      )}

      {teaser && !open && (
        <div className="relative max-w-64 rounded-xl border border-line bg-surface py-2 pl-3.5 pr-1 shadow-lg motion-safe:animate-[w2o-rise_0.3s_ease-out]">
          <button
            type="button"
            onClick={toggle}
            className="min-h-11 pr-8 text-left text-sm font-medium text-ink"
          >
            {t('teaser')}
          </button>
          <button
            type="button"
            onClick={() => setTeaser(false)}
            aria-label={t('teaserClose')}
            className="absolute right-0 top-0 grid h-11 w-11 place-items-center text-muted hover:text-ink"
          >
            <Icon name="close" size={16} />
          </button>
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
            <span
              aria-hidden
              className="absolute -right-1 -top-1 grid h-5 w-5 place-items-center rounded-full border-2 border-surface bg-danger text-xs font-bold leading-none text-white"
            >
              !
            </span>
          </>
        )}
      </button>
    </div>
  );
}
