'use client';

import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { adminApi } from '../../lib/api';
import type { Translate } from '../../lib/format';
import { ErrorBox, Spinner } from '../ui';

function Tile({ label, value, line }: { label: string; value: number | string; line?: string }) {
  return (
    <div className="rounded-xl border border-line bg-surface p-4">
      <p className="text-xs font-bold uppercase tracking-wide text-ink-soft">{label}</p>
      <p className="text-3xl font-bold">{value}</p>
      {line && <p className="text-muted">{line}</p>}
    </div>
  );
}

export default function OverviewTab() {
  const t = useTranslations() as Translate;
  const query = useQuery({ queryKey: ['admin', 'overview'], queryFn: adminApi.overview });
  if (query.isPending) return <Spinner label={t('Admin.loading')} />;
  if (query.isError) return <ErrorBox message={t('Admin.failed')} onRetry={() => query.refetch()} />;
  const o = query.data;
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <Tile
        label={t('Admin.overview.users')}
        value={o.users.total}
        line={t('Admin.overview.usersLine', { active: o.users.active, suspended: o.users.suspended, fresh: o.users.newThisWeek })}
      />
      <Tile label={t('Admin.overview.upgrades')} value={o.pendingUpgrades} />
      <Tile label={t('Admin.overview.support')} value={o.openSupport} />
      <Tile
        label={t('Admin.overview.jobs')}
        value={o.runs.queued + o.runs.running}
        line={t('Admin.overview.jobsLine', { queued: o.runs.queued, running: o.runs.running })}
      />
      <Tile
        label={t('Admin.overview.week')}
        value={o.runs.doneLast7d}
        line={t('Admin.overview.weekLine', { done: o.runs.doneLast7d, failed: o.runs.failedLast7d })}
      />
    </div>
  );
}
