'use client';

import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { billingApi } from '../../lib/api';
import type { Translate } from '../../lib/format';
import { BillingSection, HistorySection } from '../subscription/Billing';
import CurrentSubscription from '../subscription/CurrentSubscription';
import SubscriptionFaq from '../subscription/Faq';
import type { RequestDraft } from '../subscription/format';
import { PlanCards, PlanComparison } from '../subscription/Plans';
import Requests from '../subscription/Requests';
import PageNav from '../subscription/PageNav';
import UsageOverview from '../subscription/UsageOverview';
import { ErrorBox } from '../ui';

function Skeleton() {
  return (
    <div className="space-y-5" aria-busy="true">
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-40 animate-pulse rounded-xl border border-line bg-white" />
      ))}
    </div>
  );
}

export default function Subscription() {
  const t = useTranslations() as Translate;
  const subscription = useQuery({ queryKey: ['subscription'], queryFn: billingApi.subscription, refetchOnMount: 'always' });
  const plans = useQuery({ queryKey: ['plans'], queryFn: billingApi.plans, staleTime: 60_000 });
  const [period, setPeriod] = useState<'monthly' | 'yearly'>('monthly');
  const [draft, setDraft] = useState<RequestDraft | null>(null);

  const startRequest = (next: Omit<RequestDraft, 'nonce'>) => {
    setDraft({ ...next, nonce: Date.now() });
    requestAnimationFrame(() => document.getElementById('requests')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };

  const view = subscription.data;
  return (
    <div className="mx-auto max-w-5xl space-y-5 px-6 pb-6">
      <div className="pt-6">
        <h1 className="text-3xl font-bold">{t('Subscription.title')}</h1>
        <p className="text-muted">{t('Subscription.intro')}</p>
      </div>
      <PageNav ready={Boolean(subscription.data)} />

      {subscription.isError && <ErrorBox message={t('Subscription.errors.load')} onRetry={() => subscription.refetch()} />}
      {subscription.isPending && <Skeleton />}
      {view && (
        <>
          <section id="current" aria-labelledby="sub-summary" className="scroll-mt-24">
            <h2 id="sub-summary" className="text-lg font-bold">
              {t('Subscription.summary.title')}
            </h2>
            <div className="mt-3 grid gap-4 md:grid-cols-2">
              <CurrentSubscription view={view} onRequest={startRequest} />
              <UsageOverview view={view} />
            </div>
          </section>
          {plans.isError && <ErrorBox message={t('Subscription.errors.load')} onRetry={() => plans.refetch()} />}
          {plans.data && (
            <>
              <PlanCards plans={plans.data} view={view} onRequest={startRequest} period={period} setPeriod={setPeriod} />
              <PlanComparison plans={plans.data} currentCode={view.plan.code} />
            </>
          )}
          <Requests view={view} draft={draft} onClear={() => setDraft(null)} />
          <BillingSection view={view} />
          <HistorySection />
          <SubscriptionFaq />
        </>
      )}
    </div>
  );
}
