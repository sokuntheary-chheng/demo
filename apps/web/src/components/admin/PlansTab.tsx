'use client';

import type { AdminPlanRow } from '@where2open/contracts';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { adminApi } from '../../lib/api';
import type { Translate } from '../../lib/format';
import { Badge, EmptyState, ErrorBox, Spinner } from '../ui';

function PlanRow({ plan }: { plan: AdminPlanRow }) {
  const t = useTranslations() as Translate;
  return (
    <li className="rounded-xl border border-line bg-surface p-3">
      <div className="flex flex-wrap items-center gap-3">
        <p className="font-semibold">{t(`Subscription.planNames.${plan.code}`)}</p>
        <Badge>{t('Admin.plans.subscribers', { count: plan.activeSubscribers })}</Badge>
        <p className="text-muted">
          {t('Admin.plans.quota')}: {plan.monthlyAnalysisQuota === null ? t('Admin.plans.unlimited') : plan.monthlyAnalysisQuota}
        </p>
      </div>
    </li>
  );
}

export default function PlansTab() {
  const t = useTranslations() as Translate;
  const plans = useQuery({ queryKey: ['admin', 'plans'], queryFn: adminApi.plans });
  const usage = useQuery({ queryKey: ['admin', 'usage'], queryFn: adminApi.usage });

  return (
    <div className="space-y-5">
      <section className="space-y-2">
        <h2 className="text-lg font-semibold">{t('Admin.plans.title')}</h2>
        <p className="text-sm text-muted">{t('Admin.plans.editHint')}</p>
        {plans.isPending && <Spinner label={t('Admin.loading')} />}
        {plans.isError && <ErrorBox message={t('Admin.failed')} onRetry={() => plans.refetch()} />}
        <ul className="grid gap-2">
          {plans.data?.map((p) => (
            <PlanRow key={p.code} plan={p} />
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
              <li key={u.userId} className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface p-3">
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
