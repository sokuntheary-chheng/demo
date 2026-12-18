'use client';

import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { adminApi } from '../../lib/api';
import type { Translate } from '../../lib/format';
import { EmptyState, ErrorBox, Spinner } from '../ui';

const ACTIONS = [
  'user.suspended',
  'user.reactivated',
  'user.role_changed',
  'plan.quota_changed',
  'job.cancelled',
  'upgrade.approved',
  'upgrade.rejected',
  'request.under_review',
  'request.awaiting_payment',
  'payment.recorded',
  'payment.paid',
  'payment.failed',
  'subscription.activated',
  'subscription.suspend',
  'subscription.expire',
  'subscription.extend',
  'subscription.reactivate',
  'plan.updated',
  'support.updated',
  'account.deleted',
  'user.restored',
] as const;

export default function AuditTab() {
  const t = useTranslations() as Translate;
  const [action, setAction] = useState('');
  const query = useQuery({ queryKey: ['admin', 'audit', action], queryFn: () => adminApi.audit(action || undefined) });

  return (
    <div className="space-y-3">
      <label className="grid max-w-sm gap-1">
        <span className="text-xs font-medium text-ink-soft">{t('Admin.audit.action')}</span>
        <select value={action} onChange={(e) => setAction(e.target.value)} className="rounded-lg border border-line bg-surface px-3 py-2">
          <option value="">{t('Admin.audit.anyAction')}</option>
          {ACTIONS.map((a) => (
            <option key={a} value={a}>
              {t(`Support.actions.audit.${a.replace('.', '_')}`)}
            </option>
          ))}
        </select>
      </label>
      {query.isPending && <Spinner label={t('Admin.loading')} />}
      {query.isError && <ErrorBox message={t('Admin.failed')} onRetry={() => query.refetch()} />}
      {query.data?.length === 0 && <EmptyState title={t('Admin.none')} />}
      <ul className="grid gap-2">
        {query.data?.map((e) => (
          <li key={e.id} className="rounded-xl border border-line bg-surface p-3">
            <p className="font-semibold">
              {ACTIONS.includes(e.action as (typeof ACTIONS)[number]) ? t(`Support.actions.audit.${e.action.replace('.', '_')}`) : e.action}
            </p>
            <p className="text-xs text-muted">
              {new Date(e.createdAt).toLocaleString()} ·{' '}
              {t('Admin.audit.by', { who: e.actorEmail ?? t('Admin.audit.system') })}
              {e.targetType && e.targetId && ` · ${t('Admin.audit.target', { type: e.targetType, id: e.targetId.slice(0, 8) })}`}
            </p>
            {Object.keys(e.details).length > 0 && (
              <p className="mt-1 break-words text-xs text-muted">
                {Object.entries(e.details)
                  .map(([k, v]) => `${k}: ${String(v)}`)
                  .join(' · ')}
              </p>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
