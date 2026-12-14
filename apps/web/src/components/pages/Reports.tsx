'use client';

import { useTranslations } from 'next-intl';
import { Link } from '../../i18n/navigation';
import { useDeleteReport, useMyReports } from '../../lib/queries';
import { useDisplay } from '../../lib/use-display';
import ConfirmDialog from '../ConfirmDialog';
import { Badge, EmptyState, ErrorBox, Spinner } from '../ui';

export default function Reports() {
  const t = useTranslations('Reports');
  const display = useDisplay();
  const reports = useMyReports();
  const remove = useDeleteReport();
  return (
    <div className="mx-auto max-w-4xl space-y-4 p-6">
      <div>
        <h1 className="text-2xl font-bold">{t('title')}</h1>
        <p className="text-muted">{t('intro')}</p>
      </div>
      {reports.isPending && <Spinner label={t('loading')} />}
      {reports.isError && <ErrorBox message={t('failed')} onRetry={() => void reports.refetch()} />}
      {reports.data?.length === 0 && (
        <EmptyState title={t('emptyTitle')}>
          <p>{t('emptyBody')}</p>
          <Link href="/dashboard" className="mt-2 inline-block font-semibold text-brand">
            {t('toDashboard')}
          </Link>
        </EmptyState>
      )}
      <ul className="grid gap-3">
        {reports.data?.map((r) => (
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
