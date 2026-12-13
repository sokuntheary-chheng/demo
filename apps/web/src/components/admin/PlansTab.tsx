'use client';

import type { AdminPlanRow } from '@where2open/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { adminApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import type { Translate } from '../../lib/format';
import { Badge, EmptyState, ErrorBox, Spinner } from '../ui';

function PlanRow({ plan, canEdit }: { plan: AdminPlanRow; canEdit: boolean }) {
  const t = useTranslations() as Translate;
  const client = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(plan.monthlyAnalysisQuota === null ? '' : String(plan.monthlyAnalysisQuota));
  const [failed, setFailed] = useState(false);
  const save = useMutation({
    mutationFn: () => adminApi.setQuota(plan.code, value.trim() === '' ? null : Number(value)),
    onSuccess: () => {
      setEditing(false);
      setFailed(false);
      void client.invalidateQueries({ queryKey: ['admin'] });
    },
    onError: () => setFailed(true),
  });

  return (
    <li className="rounded-xl border border-line bg-white p-3">
      <div className="flex flex-wrap items-center gap-3">
        <p className="font-semibold">{t(`Subscription.planNames.${plan.code}`)}</p>
        <Badge>{t('Admin.plans.subscribers', { count: plan.activeSubscribers })}</Badge>
        <p className="text-muted">
          {t('Admin.plans.quota')}:{' '}
          {plan.monthlyAnalysisQuota === null ? t('Admin.plans.unlimited') : plan.monthlyAnalysisQuota}
        </p>
        {canEdit && !editing && (
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="ml-auto rounded-lg border border-line px-3 py-1 font-semibold hover:bg-brand-soft"
          >
            {t('Admin.plans.editQuota')}
          </button>
        )}
      </div>
      {editing && (
        <div className="mt-2 flex flex-wrap items-end gap-2">
          <label className="grid gap-1">
            <span className="text-xs font-medium text-ink-soft">{t('Admin.plans.quota')}</span>
            <input
              type="number"
              min={0}
              max={100000}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              className="w-32 rounded-lg border border-line px-3 py-2"
            />
          </label>
          <button
            type="button"
            disabled={save.isPending}
            onClick={() => save.mutate()}
            className="rounded-lg bg-brand px-4 py-2 font-semibold text-white hover:bg-brand-dark disabled:opacity-60"
          >
            {t('Admin.plans.saveQuota')}
          </button>
          <p className="basis-full text-xs text-muted">{t('Admin.plans.quotaHint')}</p>
        </div>
      )}
      {failed && (
        <div className="mt-2">
          <ErrorBox message={t('Admin.failed')} />
        </div>
      )}
    </li>
  );
}

export default function PlansTab() {
  const t = useTranslations() as Translate;
  const { state } = useAuth();
  const isSuper = state.status === 'signedIn' && state.user.role === 'super_admin';
  const plans = useQuery({ queryKey: ['admin', 'plans'], queryFn: adminApi.plans });
  const usage = useQuery({ queryKey: ['admin', 'usage'], queryFn: adminApi.usage });

  return (
    <div className="space-y-5">
      <section className="space-y-2">
        <h2 className="text-lg font-semibold">{t('Admin.plans.title')}</h2>
        {plans.isPending && <Spinner label={t('Admin.loading')} />}
        {plans.isError && <ErrorBox message={t('Admin.failed')} onRetry={() => plans.refetch()} />}
        <ul className="grid gap-2">
          {plans.data?.map((p) => (
            <PlanRow key={p.code} plan={p} canEdit={isSuper} />
          ))}
        </ul>
      </section>
      <section className="space-y-2">
        <h2 className="text-lg font-semibold">{t('Admin.plans.usageTitle')}</h2>
        {usage.isPending && <Spinner label={t('Admin.loading')} />}
        {usage.isError && <ErrorBox message={t('Admin.failed')} onRetry={() => usage.refetch()} />}
        {usage.data?.length === 0 && <EmptyState title={t('Admin.plans.noUsage')} />}
        <ul className="grid gap-2">
          {usage.data?.map((u) => {
            const near = u.quota !== null && u.used >= u.quota * 0.8;
            return (
              <li key={u.userId} className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-white p-3">
                <p className="min-w-0 flex-1 truncate font-semibold">
                  {u.fullName} <span className="font-normal text-muted">· {u.email}</span>
                </p>
                <Badge tone="brand">{t(`Subscription.planNames.${u.planCode}`)}</Badge>
                <p>
                  {u.quota === null
                    ? t('Admin.plans.usageUnlimited', { used: u.used })
                    : t('Admin.plans.usageLine', { used: u.used, quota: u.quota })}
                </p>
                {near && <Badge tone="amber">{t('Admin.plans.nearLimit')}</Badge>}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
