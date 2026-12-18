'use client';

import type { MyComparisonSummary, SavedItemView } from '@where2open/contracts';
import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { Link } from '../../i18n/navigation';
import { useDeleteComparison, useMyComparisons, useSavedSites, useUnsaveSite } from '../../lib/queries';
import { useDisplay } from '../../lib/use-display';
import ConfirmDialog from '../ConfirmDialog';
import { useCompare } from '../shell/CompareTray';
import Icon from '../shell/Icon';
import { Badge, ErrorBox, Spinner } from '../ui';

function SavedCard({ item }: { item: SavedItemView }) {
  const t = useTranslations('Favorites');
  const conf = useTranslations('Run.confidence');
  const compare = useCompare();
  const unsave = useUnsaveSite();
  const name = item.label ?? t('site');
  return (
    <li className="rounded-xl border border-line bg-surface p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold">
            {name}
            {item.rank ? (
              <span className="ml-2 text-sm font-normal text-muted">{t('rank', { rank: item.rank })}</span>
            ) : null}
          </p>
          <p className="text-sm text-muted">
            {item.khan ?? t('unknownArea')} · {item.businessType} ·{' '}
            <Link href={`/analyses/${item.runId}`} className="font-medium text-brand">
              {item.runName}
            </Link>
          </p>
        </div>
        <div className="flex items-center gap-2">
          <p className="text-2xl font-extrabold">{item.score ?? '–'}</p>
          {item.confidence && (
            <Badge tone={item.confidence === 'high' ? 'teal' : item.confidence === 'medium' ? 'amber' : 'danger'}>
              {conf(item.confidence)}
            </Badge>
          )}
        </div>
      </div>
      <p className="mt-2 rounded-lg bg-canvas p-2 text-sm">
        {item.note ? item.note : <span className="text-muted">{t('noNote')}</span>}
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-4">
        <Link href={`/analyses/${item.runId}/sites/${item.analysisId}`} className="font-semibold text-brand">
          {t('open')}
        </Link>
        <label className="inline-flex cursor-pointer items-center gap-1.5 text-sm">
          <input
            type="checkbox"
            checked={compare.has(item.analysisId)}
            disabled={!compare.has(item.analysisId) && compare.full}
            onChange={() => compare.toggle(item.analysisId)}
            className="h-4 w-4 accent-teal"
          />
          {t('addToCompare', { name })}
        </label>
        <ConfirmDialog
          trigger={t('remove')}
          title={t('removeTitle')}
          body={t('removeBody')}
          confirmLabel={t('removeConfirm')}
          cancelLabel={t('keep')}
          busy={unsave.isPending}
          onConfirm={() => unsave.mutate(item.analysisId)}
          triggerClassName="rounded-md border border-line px-3 py-1 text-sm font-semibold text-danger hover:bg-danger-soft"
        />
      </div>
    </li>
  );
}

function ComparisonCard({ item }: { item: MyComparisonSummary }) {
  const t = useTranslations('Favorites');
  const display = useDisplay();
  const remove = useDeleteComparison();
  const title = item.name ?? t('unnamedComparison', { count: item.siteCount });
  const best = Math.max(...item.scores.map((s) => s ?? -1));
  return (
    <li className="flex flex-wrap items-center gap-4 rounded-xl border border-line bg-surface p-4">
      <div
        aria-hidden
        className="relative grid h-20 w-24 shrink-0 place-items-end overflow-hidden rounded-lg border border-line bg-canvas p-1"
      >
        <svg viewBox="0 0 96 80" className="absolute inset-0 h-full w-full text-line" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M-4 24L100 38M-4 58L100 66M28 -4L38 84M64 -4L56 84" />
        </svg>
        <span className="relative w-full rounded bg-surface px-1 py-0.5 text-center text-[10px] font-medium text-ink-soft">
          {t('thumbLabel', { count: item.siteCount })}
        </span>
      </div>
      <div className="min-w-0 flex-1 basis-64">
        <p className="truncate text-base font-semibold">{title}</p>
        <p className="text-sm text-muted">{t('created', { date: display.date(item.createdAt) })}</p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {item.scores.map((s, i) => {
            const isBest = s !== null && s === best;
            return (
              <span
                key={i}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-sm ${isBest ? 'border-amber/40 bg-amber-soft' : 'border-line bg-surface'}`}
              >
                {t('siteScore', { letter: 'ABC'[i] ?? String(i + 1), score: s ?? '–' })}
                {isBest && <Badge tone="teal">{t('best')}</Badge>}
              </span>
            );
          })}
          {item.preferredAnalysisId && <Badge tone="amber">{t('hasPreferredChip')}</Badge>}
        </div>
      </div>
      <div className="flex w-full flex-col gap-2 sm:w-44">
        <Link
          href={`/compare/${item.id}`}
          className="rounded-lg bg-brand px-3 py-1.5 text-center font-semibold text-white hover:bg-brand-dark"
        >
          {t('openComparison')}
        </Link>
        <ConfirmDialog
          trigger={t('deleteComparison')}
          title={t('deleteComparisonTitle')}
          body={t('deleteComparisonBody')}
          confirmLabel={t('removeConfirm')}
          cancelLabel={t('keep')}
          busy={remove.isPending}
          onConfirm={() => remove.mutate(item.id)}
          triggerClassName="rounded-lg border border-line px-3 py-1.5 text-center font-semibold text-danger hover:bg-danger-soft"
        />
      </div>
    </li>
  );
}

function EmptySaved() {
  const t = useTranslations('Favorites');
  const chips = [
    { key: 'notes', icon: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9L12 3z' },
    { key: 'scores', icon: 'M5 20V10M12 20V4M19 20v-7' },
    { key: 'pins', icon: 'M12 21s-7-6.2-7-11a7 7 0 1114 0c0 4.8-7 11-7 11zM12 12a2.5 2.5 0 100-5 2.5 2.5 0 000 5z' },
  ];
  return (
    <div className="rounded-2xl border border-line bg-surface p-6 text-center sm:p-8">
      <span className="mx-auto grid h-14 w-14 place-items-center text-muted">
        <svg viewBox="0 0 24 24" className="h-12 w-12" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9L12 3z" />
        </svg>
      </span>
      <h3 className="mt-2 text-lg font-bold">{t('emptyTitle')}</h3>
      <p className="mx-auto mt-2 max-w-xl text-muted">{t('emptyBody')}</p>
      <ul className="mt-4 flex flex-wrap justify-center gap-2">
        {chips.map((c) => (
          <li
            key={c.key}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1 text-sm font-medium"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4 text-brand" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d={c.icon} />
            </svg>
            {t(`chip.${c.key}`)}
          </li>
        ))}
      </ul>
      <div className="mt-5 flex flex-wrap justify-center gap-3">
        <Link
          href="/analyze"
          className="inline-flex items-center gap-2 rounded-lg bg-brand px-4 py-2 font-semibold text-white hover:bg-brand-dark"
        >
          {t('toAnalysis')}
          <Icon name="arrowRight" size={16} />
        </Link>
        <Link
          href="/dashboard"
          className="inline-flex items-center rounded-lg border border-line bg-surface px-4 py-2 font-semibold hover:bg-canvas"
        >
          {t('toDashboard')}
        </Link>
      </div>
    </div>
  );
}

export default function Favorites() {
  const t = useTranslations('Favorites');
  const saved = useSavedSites();
  const comparisons = useMyComparisons();
  const compare = useCompare();
  const [query, setQuery] = useState('');
  const [type, setType] = useState('all');

  const types = useMemo(() => [...new Set((saved.data ?? []).map((s) => s.businessType))].sort(), [saved.data]);
  const q = query.trim().toLowerCase();
  const sites = useMemo(
    () =>
      (saved.data ?? []).filter(
        (s) =>
          (type === 'all' || s.businessType === type) &&
          (!q || [s.label, s.runName, s.khan, s.note].some((v) => v?.toLowerCase().includes(q))),
      ),
    [saved.data, type, q],
  );
  const comps = useMemo(
    () => (comparisons.data ?? []).filter((c) => !q || (c.name ?? '').toLowerCase().includes(q)),
    [comparisons.data, q],
  );
  const hasSaved = (saved.data?.length ?? 0) > 0;

  return (
    <div className="mx-auto max-w-5xl space-y-8 p-6 pb-28">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">{t('title')}</h1>
          <p className="text-muted">{t('intro')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex h-10 w-full items-center gap-2 rounded-lg border border-line bg-surface px-3 text-muted focus-within:ring-2 focus-within:ring-brand/30 sm:w-56">
            <Icon name="search" size={16} />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('searchPlaceholder')}
              aria-label={t('searchPlaceholder')}
              className="w-full bg-transparent text-ink outline-none placeholder:text-muted"
            />
          </label>
          <select
            value={type}
            onChange={(e) => setType(e.target.value)}
            aria-label={t('typeLabel')}
            className="h-10 rounded-lg border border-line bg-surface px-3"
          >
            <option value="all">{t('allTypes')}</option>
            {types.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
          <Link
            href="/analyze"
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-ink px-4 font-semibold text-canvas hover:opacity-90"
          >
            <Icon name="plus" size={16} />
            {t('analyzeNew')}
          </Link>
        </div>
      </div>

      <section aria-labelledby="fav-sites" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="fav-sites" className="text-lg font-semibold">
            {t('sitesTitle')} <span className="font-normal text-muted">({saved.data?.length ?? 0})</span>
          </h2>
          <div className="flex items-center gap-4">
            {compare.ids.length >= 2 && (
              <Link
                href="/compare"
                className="rounded-lg bg-brand px-4 py-1.5 font-semibold text-white hover:bg-brand-dark"
              >
                {t('compareSelected', { count: compare.ids.length })}
              </Link>
            )}
            <Link href="/help" className="inline-flex items-center gap-1.5 text-sm font-medium text-brand">
              <Icon name="help" size={16} />
              {t('howToSave')}
            </Link>
          </div>
        </div>
        {saved.isPending && <Spinner label={t('loading')} />}
        {saved.isError && <ErrorBox message={t('failed')} onRetry={() => void saved.refetch()} />}
        {saved.data && !hasSaved && <EmptySaved />}
        {hasSaved && sites.length === 0 && (
          <p className="rounded-xl border border-dashed border-line bg-surface p-5 text-center text-muted">
            {t('noMatch')}
          </p>
        )}
        <ul className="grid gap-3">
          {sites.map((item) => (
            <SavedCard key={item.analysisId} item={item} />
          ))}
        </ul>
      </section>

      <section aria-labelledby="fav-compare" className="space-y-3">
        <h2 id="fav-compare" className="text-lg font-semibold">
          {t('comparisonsTitle')} <span className="font-normal text-muted">({comparisons.data?.length ?? 0})</span>
        </h2>
        {comparisons.isPending && <Spinner label={t('loading')} />}
        {comparisons.data?.length === 0 && <p className="text-muted">{t('noComparisons')}</p>}
        {comparisons.data && comparisons.data.length > 0 && comps.length === 0 && (
          <p className="text-muted">{t('noMatch')}</p>
        )}
        <ul className="grid gap-3">
          {comps.map((c) => (
            <ComparisonCard key={c.id} item={c} />
          ))}
        </ul>
      </section>
    </div>
  );
}
