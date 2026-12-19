'use client';

import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Link } from '../../i18n/navigation';
import { useAuth } from '../../lib/auth';
import { useBusinessTypes, useRuns, useRunsSummary } from '../../lib/queries';
import Icon from '../shell/Icon';
import { EmptyState, ErrorBox, Spinner } from '../ui';
import PlanStrip from './PlanStrip';
import QuickGuide from './QuickGuide';
import RunRow from './RunRow';

type Tab = '' | 'done' | 'draft' | 'archived';

const TABS: Array<{ value: Tab; key: 'all' | 'done' | 'draft' | 'archived' }> = [
  { value: '', key: 'all' },
  { value: 'done', key: 'done' },
  { value: 'draft', key: 'draft' },
  { value: 'archived', key: 'archived' },
];

function useDebounced<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return debounced;
}

export default function Dashboard() {
  const t = useTranslations('Dashboard');
  const { state } = useAuth();
  const name = state.status === 'signedIn' ? state.user.fullName : '';
  const [q, setQ] = useState('');
  const [tab, setTab] = useState<Tab>('');
  const [typeId, setTypeId] = useState('');
  const [sort, setSort] = useState<'updated' | 'name' | 'score'>('updated');
  const types = useBusinessTypes();
  const summary = useRunsSummary().data;
  const search = useDebounced(q.trim(), 300);
  const runs = useRuns({ q: search, status: tab, businessTypeId: typeId, sort });

  const items = runs.data ?? [];
  const filtered = Boolean(search || tab || typeId);
  const showControls = (summary?.total ?? 0) > 0 || items.length > 0 || filtered;
  const counts: Record<Tab, number | undefined> = {
    '': summary?.total,
    done: summary?.byStatus.done,
    draft: summary?.byStatus.draft,
    archived: summary?.byStatus.archived,
  };

  return (
    <div className="relative min-h-full">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[url('/images/product/map_background.webp')] bg-cover bg-top opacity-60 dark:opacity-[0.07] dark:invert"
      />
      <div className="relative flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface px-6 py-4">
        <div>
          <h1 className="text-2xl font-bold">{t('title')}</h1>
          <p className="text-sm text-muted">{t('welcome', { name })}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/evaluate"
            className="rounded-lg border border-line bg-surface px-4 py-2 font-semibold hover:bg-brand-soft"
          >
            {t('evaluate')}
          </Link>
          <Link
            href="/analyses/new"
            className="inline-flex items-center gap-2 rounded-lg bg-brand px-4 py-2 font-semibold text-white hover:bg-brand-dark"
          >
            <Icon name="plus" size={16} strokeWidth={2.4} />
            {t('create')}
          </Link>
        </div>
      </div>

      <div className="relative mx-auto max-w-6xl space-y-5 p-6">
        <PlanStrip />

        <p aria-hidden className="flex items-center gap-3 text-xs font-semibold uppercase tracking-wider text-muted">
          {t('listTitle')}
          <span className="h-px flex-1 bg-line" />
        </p>

        <section aria-labelledby="dash-list" className="rounded-xl border border-line bg-surface">
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
            <h2 id="dash-list" className="text-xl font-semibold">
              {t('listHeading', { count: items.length })}
            </h2>
            {showControls && (
              <div role="group" aria-label={t('filters.status')} className="flex gap-1 rounded-full bg-canvas p-1 text-sm">
                {TABS.map(({ value, key }) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={tab === value}
                    onClick={() => setTab(value)}
                    className={`rounded-full px-3 py-1 font-medium ${tab === value ? 'bg-surface text-ink shadow-sm' : 'text-ink-soft hover:text-ink'}`}
                  >
                    {t(`tabs.${key}`)}
                    {counts[value] !== undefined && ` (${counts[value]})`}
                  </button>
                ))}
              </div>
            )}
          </div>

          {showControls && (
            <form
              role="search"
              aria-label={t('filters.label')}
              onSubmit={(e) => e.preventDefault()}
              className="grid gap-2 border-t border-line px-5 py-3 md:grid-cols-[2fr_1fr_1fr]"
            >
              <label>
                <span className="sr-only">{t('filters.search')}</span>
                <input
                  type="search"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder={t('filters.search')}
                  className="w-full rounded-lg border border-line bg-surface px-3 py-1.5"
                />
              </label>
              <label>
                <span className="sr-only">{t('filters.type')}</span>
                <select
                  value={typeId}
                  onChange={(e) => setTypeId(e.target.value)}
                  className="w-full rounded-lg border border-line bg-surface px-3 py-1.5"
                >
                  <option value="">{t('filters.anyType')}</option>
                  {types.data?.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span className="sr-only">{t('filters.sort')}</span>
                <select
                  value={sort}
                  onChange={(e) => setSort(e.target.value as 'updated' | 'name' | 'score')}
                  className="w-full rounded-lg border border-line bg-surface px-3 py-1.5"
                >
                  <option value="updated">{t('filters.sortUpdated')}</option>
                  <option value="name">{t('filters.sortName')}</option>
                  <option value="score">{t('filters.sortScore')}</option>
                </select>
              </label>
            </form>
          )}

          <div className="space-y-3 border-t border-line p-5">
            {runs.isPending && <Spinner label={t('loading')} />}
            {runs.isError && <ErrorBox message={t('loadFailed')} onRetry={() => void runs.refetch()} />}
            {runs.isSuccess && items.length === 0 && !filtered && (
              <div className="relative overflow-hidden rounded-2xl border border-line bg-gradient-to-b from-brand-soft to-surface px-5 py-10 text-center">
                <div
                  aria-hidden
                  className="pointer-events-none absolute inset-0 bg-[url('/images/product/map_background.webp')] bg-cover bg-center opacity-40 dark:opacity-[0.06] dark:invert"
                />
                <div className="relative grid justify-items-center gap-2">
                  <Image
                    src="/images/product/chosen_place.jpeg"
                    alt=""
                    width={1107}
                    height={896}
                    sizes="260px"
                    className="h-auto w-[220px] mix-blend-multiply sm:w-[260px] dark:rounded-xl dark:mix-blend-normal"
                  />
                  <h3 className="mt-2 text-lg font-bold text-ink">{t('emptyTitle')}</h3>
                  <p className="max-w-md text-ink-soft">{t('emptyBody')}</p>
                  <div className="mt-3 flex flex-wrap justify-center gap-3">
                    <Link
                      href="/analyses/new"
                      className="inline-flex items-center gap-2 rounded-lg bg-brand px-5 py-2.5 font-semibold text-white shadow-sm hover:bg-brand-dark"
                    >
                      <Icon name="plus" size={16} strokeWidth={2.4} />
                      {t('emptyFind')}
                    </Link>
                    <Link
                      href="/evaluate"
                      className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-5 py-2.5 font-semibold hover:bg-brand-soft"
                    >
                      {t('emptyEvaluate')}
                    </Link>
                  </div>
                  <p className="mt-2 text-xs text-muted">{t('emptyHint')}</p>
                </div>
              </div>
            )}
            {runs.isSuccess && items.length === 0 && filtered && (
              <EmptyState title={t('noMatchTitle')}>
                <button
                  type="button"
                  onClick={() => {
                    setQ('');
                    setTab('');
                    setTypeId('');
                  }}
                  className="font-semibold text-brand"
                >
                  {t('clearFilters')}
                </button>
              </EmptyState>
            )}
            <ul className="grid gap-3" aria-live="polite">
              {items.map((run) => (
                <RunRow key={run.id} run={run} />
              ))}
            </ul>
          </div>
        </section>

        <QuickGuide />
      </div>
    </div>
  );
}
