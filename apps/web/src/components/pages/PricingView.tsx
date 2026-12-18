'use client';

import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { billingApi } from '../../lib/api';
import type { Translate } from '../../lib/format';
import SubscriptionFaq from '../subscription/Faq';
import { PlanCards, PlanComparison } from '../subscription/Plans';
import { Badge, ErrorBox } from '../ui';

export default function PricingView() {
  const t = useTranslations() as Translate;
  const plans = useQuery({ queryKey: ['plans'], queryFn: billingApi.plans, staleTime: 60_000 });
  const [period, setPeriod] = useState<'monthly' | 'yearly'>('monthly');

  return (
    <main className="mx-auto max-w-6xl space-y-5 px-4 py-8 sm:px-6">
      <div>
        <h1 className="text-3xl font-extrabold">{t('Pricing.title')}</h1>
        <p className="text-muted">{t('Pricing.intro')}</p>
        <div className="mt-2">
          <Badge tone="amber">{t('Pricing.concept')}</Badge>
        </div>
      </div>
      {plans.isError && <ErrorBox message={t('Subscription.errors.load')} onRetry={() => plans.refetch()} />}
      {plans.isPending && (
        <div className="h-72 animate-pulse rounded-xl border border-line bg-surface" aria-busy="true" />
      )}
      {plans.data && (
        <>
          <PlanCards plans={plans.data} period={period} setPeriod={setPeriod} />
          <PlanComparison plans={plans.data} />
        </>
      )}
      <p className="rounded-lg border border-dashed border-line bg-surface p-4 text-muted">{t('Pricing.note')}</p>
      <SubscriptionFaq />
    </main>
  );
}
