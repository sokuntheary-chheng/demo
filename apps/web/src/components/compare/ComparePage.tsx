'use client';

import { useTranslations } from 'next-intl';
import { Link } from '../../i18n/navigation';
import { useComparison, useComparisonPreview } from '../../lib/queries';
import { useCompare } from '../shell/CompareTray';
import { EmptyState, ErrorBox, Spinner } from '../ui';
import ComparisonView from './ComparisonView';

export function NewComparison() {
  const t = useTranslations('Compare');
  const { ids } = useCompare();
  const preview = useComparisonPreview(ids);

  return (
    <div className="mx-auto max-w-5xl space-y-4 p-6 pb-28">
      <div>
        <h1 className="text-2xl font-bold">{t('title')}</h1>
        <p className="text-muted">{t('intro')}</p>
      </div>
      {ids.length < 2 && (
        <EmptyState title={t('needTitle')}>
          <p>{t('needBody')}</p>
          <Link href="/dashboard" className="mt-2 inline-block font-semibold text-brand">
            {t('toDashboard')}
          </Link>
        </EmptyState>
      )}
      {ids.length >= 2 && preview.isPending && <Spinner label={t('comparing')} />}
      {ids.length >= 2 && preview.isError && (
        <ErrorBox message={t('failedLoad')} onRetry={() => void preview.refetch()} />
      )}
      {ids.length >= 2 && preview.data && <ComparisonView key={ids.join('|')} comparison={preview.data} mode="new" />}
    </div>
  );
}

export function SavedComparison({ id }: { id: string }) {
  const t = useTranslations('Compare');
  const saved = useComparison(id);
  return (
    <div className="mx-auto max-w-5xl space-y-4 p-6 pb-28">
      <div>
        <h1 className="text-2xl font-bold">{saved.data?.name ?? t('savedTitle')}</h1>
        <p className="text-muted">{t('savedIntro')}</p>
      </div>
      {saved.isPending && <Spinner label={t('comparing')} />}
      {saved.isError && (
        <div className="space-y-2">
          <ErrorBox message={t('notFound')} />
          <Link href="/favorites" className="font-semibold text-brand">
            {t('toFavorites')}
          </Link>
        </div>
      )}
      {saved.data && <ComparisonView key={saved.data.id} comparison={saved.data} mode="saved" />}
    </div>
  );
}
