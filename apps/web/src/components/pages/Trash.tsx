'use client';

import type { TrashedRunView } from '@where2open/contracts';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Link } from '../../i18n/navigation';
import { ApiRequestError } from '../../lib/api';
import { usePurgeRun, useTrash, useUntrashRun } from '../../lib/queries';
import { useDisplay } from '../../lib/use-display';
import ConfirmDialog from '../ConfirmDialog';
import { Badge, EmptyState, ErrorBox, Spinner } from '../ui';

function TrashRow({ run }: { run: TrashedRunView }) {
  const t = useTranslations('Trash');
  const status = useTranslations('Dashboard.status');
  const display = useDisplay();
  const restore = useUntrashRun();
  const purge = usePurgeRun();
  const [error, setError] = useState<'draftLimit' | 'failed' | null>(null);

  async function putBack() {
    setError(null);
    try {
      await restore.mutateAsync(run.id);
    } catch (e) {
      setError(e instanceof ApiRequestError && e.code === 'draft_limit' ? 'draftLimit' : 'failed');
    }
  }

  return (
    <li className="rounded-xl border border-line bg-surface p-4">
      <div className="flex flex-wrap items-center gap-4">
        <div className="min-w-0 flex-1 basis-60">
          <p className="truncate text-base font-semibold">{run.name}</p>
          <p className="mt-0.5 text-sm text-muted">
            {run.businessTypeName} · {t('deletedOn', { date: display.date(run.deletedAt) })}
          </p>
          <div className="mt-2">
            <Badge tone="neutral">{status(run.status)}</Badge>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={restore.isPending}
            onClick={() => void putBack()}
            aria-label={t('restoreNamed', { name: run.name })}
            className="rounded-lg bg-brand px-4 py-2 font-semibold text-white hover:bg-brand-dark disabled:opacity-60"
          >
            {t('restore')}
          </button>
          <ConfirmDialog
            trigger={t('purge')}
            title={t('purgeTitle', { name: run.name })}
            body={t('purgeBody')}
            confirmLabel={t('purge')}
            cancelLabel={t('keep')}
            busy={purge.isPending}
            onConfirm={() => purge.mutate(run.id, { onError: () => setError('failed') })}
          />
        </div>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-danger">
          {t(error)}
        </p>
      )}
    </li>
  );
}

export default function Trash() {
  const t = useTranslations('Trash');
  const trash = useTrash();
  return (
    <div className="mx-auto max-w-5xl space-y-5 p-6">
      <div>
        <h1 className="text-2xl font-bold">{t('title')}</h1>
        <p className="text-muted">{t('intro')}</p>
      </div>
      {trash.isPending && <Spinner label={t('loading')} />}
      {trash.isError && <ErrorBox message={t('loadFailed')} onRetry={() => void trash.refetch()} />}
      {trash.data?.length === 0 && (
        <EmptyState title={t('emptyTitle')}>
          <Link href="/dashboard" className="font-semibold text-brand">
            {t('toDashboard')}
          </Link>
        </EmptyState>
      )}
      <ul className="grid gap-3">
        {trash.data?.map((run) => (
          <TrashRow key={run.id} run={run} />
        ))}
      </ul>
    </div>
  );
}
