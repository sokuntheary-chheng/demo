'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { adminApi } from '../../lib/api';
import type { Translate } from '../../lib/format';
import ConfirmDialog from '../ConfirmDialog';
import { Badge, EmptyState, ErrorBox, Spinner } from '../ui';

const FILTERS = ['active', 'failed', 'recent'] as const;

export default function JobsTab() {
  const t = useTranslations() as Translate;
  const client = useQueryClient();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('active');
  const [failed, setFailed] = useState(false);
  const query = useQuery({
    queryKey: ['admin', 'jobs', filter],
    queryFn: () => adminApi.jobs(filter),
    refetchInterval: filter === 'active' ? 5000 : false,
  });
  const cancel = useMutation({
    mutationFn: adminApi.cancelJob,
    onSuccess: () => {
      setFailed(false);
      void client.invalidateQueries({ queryKey: ['admin'] });
    },
    onError: () => setFailed(true),
  });

  return (
    <div className="space-y-3">
      <div role="group" aria-label={t('Admin.tabs.jobs')} className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            aria-pressed={filter === f}
            onClick={() => setFilter(f)}
            className={`rounded-lg border px-3 py-1 font-semibold ${filter === f ? 'border-brand bg-brand text-white' : 'border-line bg-surface hover:bg-brand-soft'}`}
          >
            {t(`Admin.jobs.${f}`)}
          </button>
        ))}
      </div>
      {query.isPending && <Spinner label={t('Admin.loading')} />}
      {query.isError && <ErrorBox message={t('Admin.failed')} onRetry={() => query.refetch()} />}
      {failed && <ErrorBox message={t('Admin.failed')} />}
      {query.data?.length === 0 && <EmptyState title={t('Admin.none')} />}
      <ul className="grid gap-2">
        {query.data?.map((j) => (
          <li key={j.id} className="rounded-xl border border-line bg-surface p-3">
            <div className="flex flex-wrap items-center gap-2">
              <p className="min-w-0 flex-1 truncate font-semibold">
                {j.name} <span className="font-normal text-muted">· {j.user.email}</span>
              </p>
              <Badge tone={j.status === 'failed' ? 'danger' : j.status === 'done' ? 'teal' : 'neutral'}>
                {t(`Dashboard.status.${j.status}`)}
              </Badge>
              {(j.status === 'queued' || j.status === 'running') && (
                <ConfirmDialog
                  trigger={t('Admin.jobs.cancel')}
                  title={t('Admin.jobs.cancelTitle')}
                  body={t('Admin.jobs.cancelBody')}
                  confirmLabel={t('Admin.jobs.cancel')}
                  cancelLabel={t('Admin.jobs.keep')}
                  busy={cancel.isPending}
                  onConfirm={() => cancel.mutate(j.id)}
                />
              )}
            </div>
            <p className="text-xs text-muted">
              {t('Admin.jobs.queuedAt', { date: new Date(j.createdAt).toLocaleString() })}
              {j.startedAt && ` · ${t('Admin.jobs.started', { date: new Date(j.startedAt).toLocaleString() })}`}
              {j.status === 'running' && ` · ${j.progress}%`}
              {j.stage && ` · ${t('Admin.jobs.stage', { stage: j.stage })}`}
              {j.attempts > 1 && ` · ${t('Admin.jobs.attempts', { count: j.attempts })}`}
              {j.status === 'running' && j.heartbeatAt && ` · ${t('Admin.jobs.heartbeat', { date: new Date(j.heartbeatAt).toLocaleTimeString() })}`}
            </p>
            {j.errorMessage && <p className="mt-1 text-danger">{j.errorMessage}</p>}
          </li>
        ))}
      </ul>
    </div>
  );
}
