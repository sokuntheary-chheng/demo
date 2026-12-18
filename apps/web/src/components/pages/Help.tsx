'use client';

import { createSupportMessageSchema, SUPPORT_KINDS, type SupportKind } from '@where2open/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Suspense, useId, useMemo, useState, type FormEvent } from 'react';
import { Link } from '../../i18n/navigation';
import { ApiRequestError, runsApi, supportApi } from '../../lib/api';
import type { Translate } from '../../lib/format';
import { useDisplay } from '../../lib/use-display';
import Icon, { type IconName } from '../shell/Icon';
import { Badge, ErrorBox, Spinner } from '../ui';

type Category = 'scoring' | 'plan' | 'privacy';
type Filter = 'all' | Category;

interface FaqItem {
  n: '1' | '2' | '3' | '4' | '5' | '6' | '7';
  category: Category;
  icon: IconName;
  action?: { href: '/subscription' | '/settings'; label: 'toSubscription' | 'toSettings' };
}

const FAQ: FaqItem[] = [
  { n: '1', category: 'scoring', icon: 'chart' },
  { n: '2', category: 'scoring', icon: 'help' },
  { n: '3', category: 'scoring', icon: 'pin' },
  { n: '4', category: 'plan', icon: 'calendar', action: { href: '/subscription', label: 'toSubscription' } },
  { n: '5', category: 'plan', icon: 'card', action: { href: '/subscription', label: 'toSubscription' } },
  { n: '6', category: 'privacy', icon: 'doc', action: { href: '/settings', label: 'toSettings' } },
  { n: '7', category: 'privacy', icon: 'gear', action: { href: '/settings', label: 'toSettings' } },
];

const FILTERS: Filter[] = ['all', 'scoring', 'plan', 'privacy'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isKind(value: string | null): value is SupportKind {
  return SUPPORT_KINDS.includes(value as SupportKind);
}

function FaqCard() {
  const t = useTranslations() as Translate;
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<string | null>('1');
  const baseId = useId();

  const counts = useMemo(
    () => ({
      all: FAQ.length,
      scoring: FAQ.filter((f) => f.category === 'scoring').length,
      plan: FAQ.filter((f) => f.category === 'plan').length,
      privacy: FAQ.filter((f) => f.category === 'privacy').length,
    }),
    [],
  );

  const needle = query.trim().toLowerCase();
  const visible = FAQ.filter((f) => {
    if (filter !== 'all' && f.category !== filter) return false;
    if (!needle) return true;
    return `${t(`Help.faq.q${f.n}`)} ${t(`Help.faq.a${f.n}`)}`.toLowerCase().includes(needle);
  });

  return (
    <section aria-labelledby={`${baseId}-title`} className="rounded-xl border border-line bg-surface p-4">
      <h2 id={`${baseId}-title`} className="text-sm font-bold uppercase tracking-wide text-ink-soft">
        {t('Help.faqTitle')}
      </h2>
      <label className="relative mt-3 block">
        <span className="sr-only">{t('Help.searchLabel')}</span>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('Help.searchPlaceholder')}
          className="w-full rounded-lg border border-line bg-surface py-2 pl-3 pr-3"
        />
      </label>
      <div role="group" aria-label={t('Help.filterLabel')} className="mt-3 flex flex-wrap gap-1.5">
        {FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            aria-pressed={filter === f}
            onClick={() => setFilter(f)}
            className={`rounded-full border px-3 py-1 text-sm font-medium ${
              filter === f
                ? 'border-brand bg-brand-soft text-brand-dark'
                : 'border-line bg-surface text-ink-soft hover:bg-canvas'
            }`}
          >
            {t(`Help.categories.${f}`)} ({counts[f]})
          </button>
        ))}
      </div>
      <p role="status" className="sr-only">
        {t('Help.resultCount', { count: visible.length })}
      </p>
      {visible.length === 0 ? (
        <p className="mt-4 rounded-lg border border-dashed border-line p-4 text-center text-muted">
          {t('Help.noResults')}
        </p>
      ) : (
        <ul className="mt-3 grid gap-2">
          {visible.map((f) => {
            const expanded = open === f.n || (needle.length > 0 && visible.length === 1);
            const panelId = `${baseId}-a${f.n}`;
            return (
              <li key={f.n} className="rounded-lg border border-line">
                <h3>
                  <button
                    type="button"
                    aria-expanded={expanded}
                    aria-controls={panelId}
                    onClick={() => setOpen(expanded ? null : f.n)}
                    className="flex w-full items-center gap-3 p-3 text-left"
                  >
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand-soft text-brand-dark">
                      <Icon name={f.icon} size={16} />
                    </span>
                    <span className="flex-1 font-semibold">{t(`Help.faq.q${f.n}`)}</span>
                    <Badge tone="brand">{t(`Help.categoryShort.${f.category}`)}</Badge>
                    <span aria-hidden className={`text-muted transition-transform ${expanded ? 'rotate-180' : ''}`}>
                      ▾
                    </span>
                  </button>
                </h3>
                {expanded && (
                  <div id={panelId} className="border-t border-line px-3 pb-3 pt-2 text-muted">
                    <p>{t(`Help.faq.a${f.n}`)}</p>
                    {f.action && (
                      <Link
                        href={f.action.href}
                        className="mt-2 inline-flex items-center gap-1 font-semibold text-brand hover:underline"
                      >
                        {t(`Help.${f.action.label}`)}
                        <Icon name="arrowRight" size={14} />
                      </Link>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function ContactForm() {
  const t = useTranslations() as Translate;
  const params = useSearchParams();
  const client = useQueryClient();
  const initialKind = params.get('kind');
  const analysisId = params.get('analysis');
  const runParam = params.get('run');
  const [kind, setKind] = useState<SupportKind>(isKind(initialKind) ? initialKind : 'contact');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [place, setPlace] = useState(params.get('place') ?? '');
  const [rating, setRating] = useState('');
  const [runId, setRunId] = useState(runParam && UUID.test(runParam) ? runParam : '');
  const [problem, setProblem] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const runs = useQuery({ queryKey: ['runs', 'help-picker'], queryFn: () => runsApi.list({ sort: 'updated' }) });
  const choices = (runs.data ?? []).filter((r) => r.status === 'done' || r.id === runId);
  const showRelated = kind === 'data_error' || kind === 'contact';
  const linked = analysisId && UUID.test(analysisId) && runId === runParam;

  const send = useMutation({
    mutationFn: supportApi.send,
    onSuccess: () => {
      setSent(true);
      setProblem(null);
      setSubject('');
      setMessage('');
      setRating('');
      void client.invalidateQueries({ queryKey: ['support', 'mine'] });
    },
    onError: (e) => {
      setSent(false);
      setProblem(e instanceof ApiRequestError && e.code === 'support_limit' ? t('Help.limit') : t('Help.failed'));
    },
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    setSent(false);
    const parsed = createSupportMessageSchema.safeParse({
      kind,
      subject,
      message,
      ...(kind === 'feedback' && rating ? { rating: Number(rating) } : {}),
      context: {
        ...(showRelated && linked ? { analysisId } : {}),
        ...(showRelated && runId && UUID.test(runId) ? { runId } : {}),
        ...(kind === 'data_error' && place.trim() ? { place: place.trim() } : {}),
      },
    });
    if (!parsed.success) {
      const field = parsed.error.issues[0]?.path[0];
      setProblem(field === 'subject' ? t('Help.subjectError') : t('Help.messageError'));
      return;
    }
    setProblem(null);
    send.mutate(parsed.data);
  }

  return (
    <section className="rounded-xl border border-line bg-surface p-4">
      <h2 className="text-lg font-bold">{t('Help.formTitle')}</h2>
      <p className="text-muted">{t('Help.formIntro')}</p>
      <form onSubmit={submit} className="mt-3 grid gap-3" noValidate>
        <label className="grid gap-1">
          <span className="font-medium text-ink-soft">{t('Help.kind')}</span>
          <select
            value={kind}
            onChange={(e) => setKind(e.target.value as SupportKind)}
            className="rounded-lg border border-line bg-surface px-3 py-2"
          >
            {SUPPORT_KINDS.map((k) => (
              <option key={k} value={k}>
                {t(`Support.kinds.${k}`)}
              </option>
            ))}
          </select>
        </label>
        {kind === 'data_error' && <p className="rounded-lg bg-canvas p-3 text-muted">{t('Help.dataErrorHint')}</p>}
        {showRelated && (
          <label className="grid gap-1">
            <span className="font-medium text-ink-soft">{t('Help.relatedRun')}</span>
            <select
              value={runId}
              onChange={(e) => setRunId(e.target.value)}
              className="rounded-lg border border-line bg-surface px-3 py-2"
            >
              <option value="">{t('Help.relatedNone')}</option>
              {choices.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
            {runs.isError && <span className="text-xs text-muted">{t('Help.relatedFailed')}</span>}
          </label>
        )}
        {kind === 'data_error' && (
          <label className="grid gap-1">
            <span className="font-medium text-ink-soft">{t('Help.place')}</span>
            <input
              value={place}
              maxLength={200}
              onChange={(e) => setPlace(e.target.value)}
              className="rounded-lg border border-line px-3 py-2"
            />
          </label>
        )}
        <label className="grid gap-1">
          <span className="font-medium text-ink-soft">{t('Help.subject')}</span>
          <input
            value={subject}
            maxLength={150}
            onChange={(e) => setSubject(e.target.value)}
            className="rounded-lg border border-line px-3 py-2"
          />
        </label>
        <label className="grid gap-1">
          <span className="font-medium text-ink-soft">{t('Help.message')}</span>
          <textarea
            value={message}
            maxLength={4000}
            rows={5}
            placeholder={t('Help.messagePlaceholder')}
            onChange={(e) => setMessage(e.target.value)}
            className="rounded-lg border border-line px-3 py-2"
          />
        </label>
        {kind === 'feedback' && (
          <label className="grid gap-1">
            <span className="font-medium text-ink-soft">{t('Help.rating')}</span>
            <select
              value={rating}
              onChange={(e) => setRating(e.target.value)}
              className="rounded-lg border border-line bg-surface px-3 py-2"
            >
              <option value="">{t('Help.noRating')}</option>
              {[5, 4, 3, 2, 1].map((n) => (
                <option key={n} value={n}>
                  {t('Help.ratingOption', { count: n })}
                </option>
              ))}
            </select>
          </label>
        )}
        {problem && <ErrorBox message={problem} />}
        {sent && (
          <p role="status" className="text-teal">
            {t('Help.sent')}
          </p>
        )}
        <p className="text-xs text-muted">{t('Help.replyNote')}</p>
        <div>
          <button
            type="submit"
            disabled={send.isPending}
            className="rounded-lg bg-brand px-4 py-2 font-semibold text-white hover:bg-brand-dark disabled:opacity-60"
          >
            {t('Help.send')}
          </button>
        </div>
      </form>
    </section>
  );
}

function MyMessages() {
  const t = useTranslations() as Translate;
  const display = useDisplay();
  const query = useQuery({ queryKey: ['support', 'mine'], queryFn: supportApi.mine });
  const tone = { open: 'neutral', in_progress: 'amber', resolved: 'teal', dismissed: 'neutral' } as const;
  return (
    <section className="rounded-xl border border-line bg-surface p-4">
      <h2 className="text-sm font-bold uppercase tracking-wide text-ink-soft">{t('Help.mineTitle')}</h2>
      <p className="text-muted">{t('Help.mineIntro')}</p>
      {query.isPending && (
        <div className="mt-2">
          <Spinner label={t('Common.loading')} />
        </div>
      )}
      {query.isError && (
        <div className="mt-2">
          <ErrorBox message={t('Help.failed')} onRetry={() => query.refetch()} />
        </div>
      )}
      {query.data?.length === 0 && (
        <p className="mt-3 flex items-start gap-2 rounded-lg bg-canvas p-3 text-muted">
          <Icon name="bell" size={16} />
          <span>{t('Help.mineEmpty')}</span>
        </p>
      )}
      <ul className="mt-3 grid gap-2">
        {query.data?.map((m) => (
          <li key={m.id} className="rounded-lg border border-line p-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="brand">{t(`Support.kinds.${m.kind}`)}</Badge>
              <Badge tone={tone[m.status]}>{t(`Support.statuses.${m.status}`)}</Badge>
              <span className="text-xs text-muted">{display.date(m.createdAt)}</span>
            </div>
            <p className="mt-1 font-semibold">{m.subject}</p>
            <p className="whitespace-pre-wrap text-muted">{m.message}</p>
            {m.adminNote && (
              <p className="mt-2 rounded-lg bg-canvas p-2">
                <span className="font-semibold">{t('Help.reply')}: </span>
                {m.adminNote}
              </p>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function Help() {
  const t = useTranslations() as Translate;
  return (
    <div className="mx-auto max-w-6xl space-y-5 p-6">
      <div>
        <h1 className="text-2xl font-bold">{t('Help.title')}</h1>
        <p className="text-muted">{t('Help.intro')}</p>
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <FaqCard />
        <div className="space-y-5">
          <Suspense fallback={<Spinner label={t('Common.loading')} />}>
            <ContactForm />
          </Suspense>
          <MyMessages />
        </div>
      </div>
    </div>
  );
}
