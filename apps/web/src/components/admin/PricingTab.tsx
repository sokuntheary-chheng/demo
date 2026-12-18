'use client';

import type { PlanSummary } from '@where2open/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { useAuth } from '../../lib/auth';
import { ApiRequestError, billingApi } from '../../lib/api';
import type { Translate } from '../../lib/format';
import { formatMoney } from '../subscription/format';
import { ErrorBox, Spinner } from '../ui';

const input = 'rounded-lg border border-line bg-surface px-3 py-2';

const numberOrNull = (v: string) => (v.trim() === '' ? null : Number(v));

function PlanForm({ plan, canEdit }: { plan: PlanSummary; canEdit: boolean }) {
  const t = useTranslations() as Translate;
  const locale = useLocale();
  const client = useQueryClient();
  const [name, setName] = useState(plan.name);
  const [description, setDescription] = useState(plan.description ?? '');
  const [quota, setQuota] = useState(plan.monthlyAnalysisQuota === null ? '' : String(plan.monthlyAnalysisQuota));
  const [monthly, setMonthly] = useState(plan.monthlyPrice === null ? '' : String(plan.monthlyPrice));
  const [yearly, setYearly] = useState(plan.yearlyPrice === null ? '' : String(plan.yearlyPrice));
  const [currency, setCurrency] = useState(plan.currency ?? 'USD');
  const [grace, setGrace] = useState(String(plan.graceDays));
  const [compare, setCompare] = useState(plan.maxCompareSites === null ? '' : String(plan.maxCompareSites));
  const [requestable, setRequestable] = useState(plan.requestable);
  const [features, setFeatures] = useState(plan.features.join(', '));
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const free = plan.code === 'free';

  const monthlyNum = numberOrNull(monthly);
  const yearlyNum = numberOrNull(yearly);
  const preview = monthlyNum !== null && yearlyNum !== null && monthlyNum > 0 && yearlyNum < monthlyNum * 12
    ? { saving: Math.round((monthlyNum * 12 - yearlyNum) * 100) / 100, percent: Math.round(((monthlyNum * 12 - yearlyNum) / (monthlyNum * 12)) * 1000) / 10 }
    : null;

  const save = useMutation({
    mutationFn: () =>
      billingApi.updatePlan(plan.code, {
        name: name.trim(),
        description: description.trim() || null,
        monthlyAnalysisQuota: numberOrNull(quota),
        monthlyPrice: free || plan.code === 'enterprise' ? null : monthlyNum,
        yearlyPrice: free || plan.code === 'enterprise' ? null : yearlyNum,
        currency: monthlyNum !== null || yearlyNum !== null ? currency : plan.currency,
        graceDays: Number(grace) || 0,
        maxCompareSites: numberOrNull(compare),
        isRequestable: requestable,
        features: features.split(',').map((f) => f.trim()).filter(Boolean),
      }),
    onSuccess: () => {
      setSaved(true);
      setError(null);
      void client.invalidateQueries({ queryKey: ['admin'] });
      void client.invalidateQueries({ queryKey: ['plans'] });
    },
    onError: (e) => {
      setSaved(false);
      setError(e instanceof ApiRequestError && e.status === 403 ? t('Admin.subs.superOnly') : t('Admin.failed'));
    },
  });

  return (
    <form
      className="grid gap-3 rounded-xl border border-line bg-surface p-4"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      <h3 className="text-base font-bold">{plan.name} <span className="text-sm font-normal text-muted">({plan.code})</span></h3>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1"><span className="text-xs font-medium text-ink-soft">{t('Admin.subs.planName')}</span>
          <input value={name} maxLength={80} disabled={!canEdit} onChange={(e) => setName(e.target.value)} className={input} /></label>
        <label className="grid gap-1"><span className="text-xs font-medium text-ink-soft">{t('Admin.subs.quota')}</span>
          <input type="number" min={0} value={quota} placeholder={t('Admin.subs.custom')} disabled={!canEdit} onChange={(e) => setQuota(e.target.value)} className={input} /></label>
        <label className="grid gap-1 sm:col-span-2"><span className="text-xs font-medium text-ink-soft">{t('Admin.subs.description')}</span>
          <input value={description} maxLength={300} disabled={!canEdit} onChange={(e) => setDescription(e.target.value)} className={input} /></label>
        {!free && plan.code !== 'enterprise' && (
          <>
            <label className="grid gap-1"><span className="text-xs font-medium text-ink-soft">{t('Admin.subs.monthlyPrice')}</span>
              <input type="number" min={0} step="0.01" value={monthly} disabled={!canEdit} onChange={(e) => setMonthly(e.target.value)} className={input} /></label>
            <label className="grid gap-1"><span className="text-xs font-medium text-ink-soft">{t('Admin.subs.yearlyPrice')}</span>
              <input type="number" min={0} step="0.01" value={yearly} disabled={!canEdit} onChange={(e) => setYearly(e.target.value)} className={input} /></label>
            <label className="grid gap-1"><span className="text-xs font-medium text-ink-soft">{t('Admin.subs.currency')}</span>
              <select value={currency} disabled={!canEdit} onChange={(e) => setCurrency(e.target.value)} className={input}><option value="USD">USD</option><option value="KHR">KHR</option></select></label>
          </>
        )}
        <label className="grid gap-1"><span className="text-xs font-medium text-ink-soft">{t('Admin.subs.compareSites')}</span>
          <input type="number" min={2} max={20} value={compare} placeholder={t('Admin.subs.compareDefault')} disabled={!canEdit} onChange={(e) => setCompare(e.target.value)} className={input} /></label>
        <label className="grid gap-1"><span className="text-xs font-medium text-ink-soft">{t('Admin.subs.graceDays')}</span>
          <input type="number" min={0} max={60} value={grace} disabled={!canEdit} onChange={(e) => setGrace(e.target.value)} className={input} /></label>
        <label className="grid gap-1 sm:col-span-2"><span className="text-xs font-medium text-ink-soft">{t('Admin.subs.features')}</span>
          <input value={features} disabled={!canEdit} onChange={(e) => setFeatures(e.target.value)} className={input} /></label>
        {!free && (
          <label className="flex items-center gap-2"><input type="checkbox" checked={requestable} disabled={!canEdit} onChange={(e) => setRequestable(e.target.checked)} /><span>{t('Admin.subs.available')}</span></label>
        )}
      </div>
      {!free && (
        <p className="text-sm text-muted">
          {preview && currency
            ? t('Admin.subs.discountPreview', { amount: formatMoney(preview.saving, currency, locale), percent: preview.percent })
            : t('Admin.subs.noDiscountPreview')}
        </p>
      )}
      <p className="text-xs text-muted">{t('Admin.subs.noRetroactive')}</p>
      {error && <ErrorBox message={error} />}
      {saved && <p role="status" className="text-teal">{t('Admin.subs.saved')}</p>}
      {canEdit && (
        <div>
          <button type="submit" disabled={save.isPending} className="rounded-lg bg-brand px-4 py-2 font-semibold text-white hover:bg-brand-dark disabled:opacity-60">{t('Admin.subs.save')}</button>
        </div>
      )}
    </form>
  );
}

export default function PricingTab() {
  const t = useTranslations() as Translate;
  const { state } = useAuth();
  const plans = useQuery({ queryKey: ['admin', 'plan-config'], queryFn: billingApi.planConfig });
  const canEdit = state.status === 'signedIn' && state.user.role === 'super_admin';
  if (plans.isPending) return <Spinner label={t('Admin.loading')} />;
  if (plans.isError) return <ErrorBox message={t('Admin.failed')} onRetry={() => plans.refetch()} />;
  return (
    <div className="space-y-3">
      <h2 className="text-lg font-semibold">{t('Admin.subs.pricingTitle')}</h2>
      {!canEdit && <p className="rounded-lg bg-canvas p-3 text-muted">{t('Admin.subs.superOnly')}</p>}
      <div className="grid gap-3">
        {plans.data.map((p) => (
          <PlanForm key={`${p.code}-${p.name}-${p.monthlyPrice}-${p.yearlyPrice}`} plan={p} canEdit={canEdit} />
        ))}
      </div>
    </div>
  );
}
