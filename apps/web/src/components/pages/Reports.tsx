'use client';

import { useMemo, useState, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { Link } from '../../i18n/navigation';
import { useDeleteReport, useMyReports } from '../../lib/queries';
import { useDisplay } from '../../lib/use-display';
import ConfirmDialog from '../ConfirmDialog';
import { Badge, ErrorBox, Spinner } from '../ui';

type Filter = 'all' | 'shared' | 'private';
type Sort = 'newest' | 'oldest' | 'title';

function Icon({ children, className = 'h-4 w-4' }: { children: ReactNode; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

const controlClass =
  'flex h-9 items-center gap-2 rounded-lg border border-line bg-surface px-3 text-sm text-ink focus-within:ring-2 focus-within:ring-brand/30';

function EmptyReports() {
  const t = useTranslations('Reports');
  const features = [
    {
      key: 'locked',
      icon: (
        <Icon>
          <rect x="5" y="11" width="14" height="9" rx="2" />
          <path d="M8 11V8a4 4 0 0 1 8 0v3" />
        </Icon>
      ),
    },
    {
      key: 'data',
      icon: (
        <Icon>
          <circle cx="9" cy="8" r="3" />
          <path d="M3 19c0-3 2.7-5 6-5s6 2 6 5" />
          <path d="M16 6a3 3 0 0 1 0 6M18 14c1.7.6 3 2.2 3 5" />
        </Icon>
      ),
    },
    {
      key: 'export',
      icon: (
        <Icon>
          <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
          <path d="M14 3v5h5M12 11v5M9.5 13.5 12 16l2.5-2.5" />
        </Icon>
      ),
    },
  ];
  return (
    <section className="rounded-2xl border border-line bg-surface p-6 sm:p-8">
      <div className="mx-auto flex max-w-2xl flex-col items-center text-center">
        <span className="text-muted">
          <Icon className="h-14 w-14">
            <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h4" />
            <path d="M14 3v5h5v2M9 9h3M9 13h2" />
            <circle cx="17" cy="17" r="4" />
            <path d="M17 15v2l1.2 1" />
          </Icon>
        </span>
        <h2 className="mt-3 text-lg font-bold text-ink">{t('emptyTitle')}</h2>
        <p className="mt-2 text-muted">{t('emptyBody')}</p>
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          <Link
            href="/analyze"
            className="inline-flex items-center gap-2 rounded-lg bg-brand px-4 py-2 font-semibold text-white hover:bg-brand-dark"
          >
            {t('toAnalysis')}
            <Icon>
              <path d="M5 12h14M13 6l6 6-6 6" />
            </Icon>
          </Link>
          <Link
            href="/dashboard"
            className="inline-flex items-center rounded-lg border border-line bg-surface px-4 py-2 font-semibold text-ink hover:bg-canvas"
          >
            {t('toDashboard')}
          </Link>
        </div>
      </div>
      <div className="mx-auto mt-8 max-w-3xl rounded-xl border border-line p-5">
        <h3 className="font-semibold text-ink">{t('includedTitle')}</h3>
        <ul className="mt-4 grid gap-5 sm:grid-cols-3">
          {features.map((f) => (
            <li key={f.key} className="flex gap-3">
              <span className="mt-0.5 shrink-0 text-muted">{f.icon}</span>
              <div>
                <p className="text-sm font-semibold text-ink">{t(`feature.${f.key}.title`)}</p>
                <p className="mt-1 text-sm text-muted">{t(`feature.${f.key}.body`)}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
      <p className="mx-auto mt-4 max-w-3xl rounded-lg bg-canvas px-4 py-3 text-sm text-ink">
        <span className="font-semibold">{t('tipLabel')}</span> {t('tip')}
      </p>
    </section>
  );
}

export default function Reports() {
  const t = useTranslations('Reports');
  const display = useDisplay();
  const reports = useMyReports();
  const remove = useDeleteReport();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [sort, setSort] = useState<Sort>('newest');

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const rows = (reports.data ?? []).filter((r) => {
      if (filter === 'shared' && r.activeShares === 0) return false;
      if (filter === 'private' && r.activeShares > 0) return false;
      return !q || r.title.toLowerCase().includes(q) || r.runName.toLowerCase().includes(q);
    });
    return rows.sort((a, b) => {
      if (sort === 'title') return a.title.localeCompare(b.title);
      const diff = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      return sort === 'oldest' ? diff : -diff;
    });
  }, [reports.data, query, filter, sort]);

  const hasReports = (reports.data?.length ?? 0) > 0;

  return (
    <div className="mx-auto max-w-5xl space-y-5 p-6">
      <div>
        <h1 className="text-2xl font-bold">{t('title')}</h1>
        <p className="text-muted">{t('intro')}</p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <label className={`${controlClass} w-full text-muted sm:w-72`}>
          <Icon>
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </Icon>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('searchPlaceholder')}
            aria-label={t('searchPlaceholder')}
            className="w-full bg-transparent text-ink outline-none placeholder:text-muted"
          />
        </label>
        <div className="flex flex-wrap items-center gap-3 sm:ml-auto">
          <label className={controlClass}>
            <Icon>
              <path d="M4 5h16l-6 7v6l-4 2v-8z" />
            </Icon>
            <select
              value={filter}
              onChange={(e) => setFilter(e.target.value as Filter)}
              aria-label={t('filterLabel')}
              className="bg-transparent outline-none"
            >
              <option value="all">{t('filterAll')}</option>
              <option value="shared">{t('filterShared')}</option>
              <option value="private">{t('filterPrivate')}</option>
            </select>
          </label>
          <label className={controlClass}>
            <Icon>
              <path d="M7 4v16M7 20l-3-3M7 20l3-3M17 20V4M17 4l-3 3M17 4l3 3" />
            </Icon>
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as Sort)}
              aria-label={t('sortLabel')}
              className="bg-transparent outline-none"
            >
              <option value="newest">{t('sortNewest')}</option>
              <option value="oldest">{t('sortOldest')}</option>
              <option value="title">{t('sortTitle')}</option>
            </select>
          </label>
          <button
            type="button"
            disabled
            title={t('createHint')}
            className="flex h-9 cursor-not-allowed items-center gap-2 rounded-lg bg-canvas px-3 text-sm font-semibold text-muted"
          >
            <Icon>
              <path d="M12 5v14M5 12h14" />
            </Icon>
            {t('create')}
          </button>
        </div>
      </div>

      {reports.isPending && <Spinner label={t('loading')} />}
      {reports.isError && <ErrorBox message={t('failed')} onRetry={() => void reports.refetch()} />}
      {reports.data && !hasReports && <EmptyReports />}
      {hasReports && visible.length === 0 && (
        <p className="rounded-xl border border-dashed border-line bg-surface p-6 text-center text-muted">
          {t('noMatch')}
        </p>
      )}
      <ul className="grid gap-3">
        {visible.map((r) => (
          <li
            key={r.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface p-4"
          >
            <div className="min-w-0">
              <p className="truncate font-semibold">{r.title}</p>
              <p className="text-sm text-muted">
                <Link href={`/analyses/${r.runId}`} className="font-medium text-brand">
                  {r.runName}
                </Link>{' '}
                · {t('row', { sites: r.siteCount, date: display.date(r.createdAt) })}
                {r.activeShares > 0 && (
                  <span className="ml-2">
                    <Badge tone="teal">{t('shared', { count: r.activeShares })}</Badge>
                  </span>
                )}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Link
                href={`/reports/${r.id}`}
                className="rounded-lg bg-brand px-3 py-1.5 font-semibold text-white hover:bg-brand-dark"
              >
                {t('open')}
              </Link>
              <ConfirmDialog
                trigger={t('delete')}
                title={t('deleteTitle')}
                body={t('deleteBody')}
                confirmLabel={t('deleteConfirm')}
                cancelLabel={t('keep')}
                busy={remove.isPending}
                onConfirm={() => remove.mutate(r.id)}
                triggerClassName="rounded-md border border-line px-3 py-1.5 text-sm font-semibold text-danger hover:bg-danger-soft"
              />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
