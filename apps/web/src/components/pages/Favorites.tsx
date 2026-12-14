'use client';

import type { SavedItemView } from '@where2open/contracts';
import { useTranslations } from 'next-intl';
import { Link } from '../../i18n/navigation';
import { useDeleteComparison, useMyComparisons, useSavedSites, useUnsaveSite } from '../../lib/queries';
import { useDisplay } from '../../lib/use-display';
import ConfirmDialog from '../ConfirmDialog';
import { useCompare } from '../shell/CompareTray';
import { Badge, EmptyState, ErrorBox, Spinner } from '../ui';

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

export default function Favorites() {
  const t = useTranslations('Favorites');
  const display = useDisplay();
  const saved = useSavedSites();
  const comparisons = useMyComparisons();
  const remove = useDeleteComparison();
  const compare = useCompare();

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6 pb-28">
      <div>
        <h1 className="text-2xl font-bold">{t('title')}</h1>
        <p className="text-muted">{t('intro')}</p>
      </div>

      <section aria-labelledby="fav-sites" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="fav-sites" className="text-lg font-semibold">
            {t('sitesTitle')}
          </h2>
          {compare.ids.length >= 2 && (
            <Link
              href="/compare"
              className="rounded-lg bg-brand px-4 py-1.5 font-semibold text-white hover:bg-brand-dark"
            >
              {t('compareSelected', { count: compare.ids.length })}
            </Link>
          )}
        </div>
        {saved.isPending && <Spinner label={t('loading')} />}
        {saved.isError && <ErrorBox message={t('failed')} onRetry={() => void saved.refetch()} />}
        {saved.data?.length === 0 && (
          <EmptyState title={t('emptyTitle')}>
            <p>{t('emptyBody')}</p>
            <Link href="/dashboard" className="mt-2 inline-block font-semibold text-brand">
              {t('toDashboard')}
            </Link>
          </EmptyState>
        )}
        <ul className="grid gap-3">
          {saved.data?.map((item) => (
            <SavedCard key={item.analysisId} item={item} />
          ))}
        </ul>
      </section>

      <section aria-labelledby="fav-compare" className="space-y-3">
        <h2 id="fav-compare" className="text-lg font-semibold">
          {t('comparisonsTitle')}
        </h2>
        {comparisons.isPending && <Spinner label={t('loading')} />}
        {comparisons.data?.length === 0 && <p className="text-muted">{t('noComparisons')}</p>}
        <ul className="grid gap-2">
          {comparisons.data?.map((c) => (
            <li
              key={c.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-surface p-3"
            >
              <div className="min-w-0">
                <p className="truncate font-semibold">{c.name ?? t('unnamedComparison', { count: c.siteCount })}</p>
                <p className="text-xs text-muted">
                  {c.scores.map((s, i) => `${'ABC'[i]} ${s ?? '–'}`).join(' · ')} ·{' '}
                  {display.date(c.createdAt)}
                  {c.preferredAnalysisId ? ` · ${t('hasPreferred')}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Link
                  href={`/compare/${c.id}`}
                  className="rounded-lg bg-brand px-3 py-1.5 font-semibold text-white hover:bg-brand-dark"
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
                  onConfirm={() => remove.mutate(c.id)}
                  triggerClassName="rounded-md border border-line px-3 py-1.5 text-sm font-semibold text-danger hover:bg-danger-soft"
                />
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
