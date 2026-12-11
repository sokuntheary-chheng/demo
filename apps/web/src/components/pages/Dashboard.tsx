'use client';

import type { SubscriptionView } from '@where2open/contracts';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Link } from '../../i18n/navigation';
import { billingApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { Badge, EmptyState } from '../ui';
import UsageMeter from './UsageMeter';

export default function Dashboard() {
  const t = useTranslations('Dashboard');
  const tp = useTranslations('Subscription');
  const { state } = useAuth();
  const name = state.status === 'signedIn' ? state.user.fullName : '';
  const [plan, setPlan] = useState<SubscriptionView | null>(null);

  useEffect(() => {
    billingApi
      .subscription()
      .then(setPlan)
      .catch(() => setPlan(null));
  }, []);
  return (
    <div className="mx-auto max-w-5xl space-y-5 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{t('title')}</h1>
          <p className="text-muted">{t('welcome', { name })}</p>
        </div>
        <Link href="/analyze" className="rounded-lg bg-brand px-4 py-2 font-semibold text-white hover:bg-brand-dark">
          {t('create')}
        </Link>
      </div>

      {plan && (
        <section aria-labelledby="dash-plan" className="rounded-xl border border-line bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="dash-plan" className="text-lg font-semibold">
              {t('plan', { plan: tp(`planNames.${plan.plan.code}`) })}
            </h2>
            <Link href="/subscription" className="font-semibold text-brand">
              {t('managePlan')}
            </Link>
          </div>
          <div className="mt-2 max-w-md">
            <UsageMeter usage={plan.usage} />
          </div>
        </section>
      )}

      <section aria-labelledby="dash-list" className="space-y-2">
        <div className="flex items-center gap-2">
          <h2 id="dash-list" className="text-lg font-semibold">
            {t('listTitle')}
          </h2>
          <Badge tone="amber">{t('planned')}</Badge>
        </div>
        <EmptyState title={t('emptyTitle')}>
          <p>{t('emptyBody')}</p>
          <Link href="/analyze" className="mt-3 inline-block font-semibold text-brand">
            {t('create')}
          </Link>
        </EmptyState>
      </section>

      <section aria-labelledby="dash-steps" className="rounded-xl border border-line bg-white p-4">
        <h2 id="dash-steps" className="text-lg font-semibold">
          {t('stepsTitle')}
        </h2>
        <ol className="mt-2 grid gap-2 md:grid-cols-3">
          {(['s1', 's2', 's3'] as const).map((k, i) => (
            <li key={k} className="rounded-lg bg-canvas p-3">
              <span className="font-bold text-brand">{i + 1}.</span> {t(`steps.${k}`)}
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
