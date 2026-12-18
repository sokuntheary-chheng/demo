'use client';

import type { PlanSummary, SubscriptionView } from '@where2open/contracts';
import { useLocale, useTranslations } from 'next-intl';
import type { Translate } from '../../lib/format';
import { Link } from '../../i18n/navigation';
import { Badge } from '../ui';
import { formatMoney, type RequestDraft } from './format';

type Period = 'monthly' | 'yearly';
type Cell = 'yes' | 'no' | 'planned' | { text: string };

const AUDIENCE = { free: 'free', business: 'business', enterprise: 'enterprise' } as const;

function PriceBlock({ plan, period, t, locale }: { plan: PlanSummary; period: Period; t: Translate; locale: string }) {
  if (plan.code === 'free') return <p className="text-3xl font-bold">{formatMoney(0, 'USD', locale)}</p>;
  if (plan.code === 'enterprise' || plan.customPricing) {
    return <p className="text-xl font-bold">{t('Subscription.plans.custom')}</p>;
  }
  const price = period === 'monthly' ? plan.monthlyPrice : plan.yearlyPrice;
  if (price === null) {
    return (
      <div>
        <p className="text-xl font-bold">{t('Subscription.plans.tbc')}</p>
        <p className="text-sm text-muted">{t('Subscription.plans.requestQuote')}</p>
      </div>
    );
  }
  return (
    <div>
      <p className="text-3xl font-bold">
        {formatMoney(price, plan.currency, locale)}
        <span className="text-base font-medium text-muted"> / {t(`Subscription.period.unit.${period}`)}</span>
      </p>
      {period === 'yearly' && plan.yearly && plan.currency && (
        <p className="mt-1 text-sm text-muted">
          {t('Subscription.plans.effective', { amount: formatMoney(plan.yearly.effectiveMonthly, plan.currency, locale) })}
        </p>
      )}
    </div>
  );
}

export function PlanCards({
  plans,
  view,
  onRequest,
  period,
  setPeriod,
}: {
  plans: PlanSummary[];
  view?: SubscriptionView;
  onRequest?: (draft: Omit<RequestDraft, 'nonce'>) => void;
  period: Period;
  setPeriod: (p: Period) => void;
}) {
  const t = useTranslations() as Translate;
  const locale = useLocale();
  const business = plans.find((p) => p.code === 'business');
  const hasDiscount = Boolean(business?.yearly);
  const busy = Boolean(view?.pendingRequest);

  return (
    <section id="plans" aria-labelledby="sub-plans" className="scroll-mt-24 rounded-xl border border-line bg-surface p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="sub-plans" className="text-lg font-bold">
            {t('Subscription.plans.title')}
          </h2>
          <p className="text-muted">{t('Subscription.plans.intro')}</p>
        </div>
        <div role="group" aria-label={t('Subscription.plans.toggle')} className="inline-flex rounded-lg border border-line p-0.5">
          {(['monthly', 'yearly'] as const).map((p) => (
            <button
              key={p}
              type="button"
              aria-pressed={period === p}
              onClick={() => setPeriod(p)}
              className={`rounded-md px-3 py-1.5 font-semibold ${period === p ? 'bg-brand text-white' : 'text-ink-soft hover:bg-canvas'}`}
            >
              {t(`Subscription.period.${p}`)}
              {p === 'yearly' && hasDiscount && business?.yearly && (
                <span className="ml-1 text-xs">({t('Subscription.plans.save', { percent: business.yearly.discountPercent })})</span>
              )}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-6 grid gap-4 pt-2 lg:grid-cols-3">
        {plans.map((plan) => {
          const current = view !== undefined && view.plan.code === plan.code && !view.lapsed;
          const isBusiness = plan.code === 'business';
          return (
            <article
              key={plan.code}
              aria-label={plan.name}
              className={`relative flex flex-col rounded-xl border bg-surface p-4 ${
                isBusiness
                  ? 'border-brand shadow-xl ring-1 ring-brand lg:-my-3 lg:py-7'
                  : current && plan.code !== 'free'
                    ? 'border-brand ring-1 ring-brand'
                    : 'border-line'
              }`}
            >
              {isBusiness && (
                <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-brand px-4 py-1 text-xs font-bold uppercase tracking-wide text-white shadow">
                  {t('Subscription.plans.recommended')}
                </span>
              )}
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-lg font-bold">{plan.name}</h3>
                {current ? <Badge tone="brand">{t('Subscription.plans.currentBadge')}</Badge> : isBusiness && <Badge tone="brand">{t('Subscription.plans.popular')}</Badge>}
              </div>
              <p className="mt-1 min-h-10 text-sm text-muted">{plan.description ?? t(`Subscription.plans.purpose.${AUDIENCE[plan.code as keyof typeof AUDIENCE] ?? 'free'}`)}</p>
              <div className="mt-3">
                <PriceBlock plan={plan} period={period} t={t} locale={locale} />
                {isBusiness && period === 'yearly' && plan.yearly && plan.currency && (
                  <p className="mt-1 text-sm font-semibold text-teal">
                    {t('Subscription.plans.saves', {
                      amount: formatMoney(plan.yearly.annualSavings, plan.currency, locale),
                      percent: plan.yearly.discountPercent,
                    })}
                  </p>
                )}
                {isBusiness && (
                  <p className="mt-1 text-xs text-muted">
                    {t(period === 'monthly' ? 'Subscription.plans.explainMonthly' : 'Subscription.plans.explainYearly')}
                  </p>
                )}
              </div>
              <ul className="mt-3 grid flex-1 content-start gap-1 text-sm">
                <li className="flex gap-2">
                  <span aria-hidden className="text-teal">✓</span>
                  {plan.monthlyAnalysisQuota === null
                    ? t('Subscription.plans.quotaCustom')
                    : t('Subscription.plans.quota', { count: plan.monthlyAnalysisQuota })}
                </li>
                <li className="flex gap-2">
                  <span aria-hidden className="text-teal">✓</span>
                  {t('Subscription.plans.compare', { count: plan.compareLimit })}
                </li>
                {plan.features
                  .filter((f) => f !== 'analyses_limited' && f !== 'analyses_larger' && f !== 'custom_quota' && f !== 'compare_three')
                  .map((f) => (
                    <li key={f} className="flex gap-2">
                      <span aria-hidden className="text-teal">✓</span>
                      {t(`Subscription.features.${f}`)}
                    </li>
                  ))}
              </ul>
              <div className="mt-4">
                {plan.code === 'free' && onRequest && (
                  <p className="text-sm text-muted">{current ? t('Subscription.plans.youAreHere') : t('Subscription.plans.freeNote')}</p>
                )}
                {plan.code === 'free' && !onRequest && (
                  <Link
                    href="/register"
                    className="mt-2 inline-flex min-h-11 w-full items-center justify-center rounded-lg border border-line px-3 py-2 font-semibold hover:bg-brand-soft"
                  >
                    {t('Pricing.free.cta')}
                  </Link>
                )}
                {isBusiness && !onRequest && (
                  <Link
                    href="/subscription"
                    className="inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-brand px-3 py-2 font-semibold text-white hover:bg-brand-dark"
                  >
                    {t('Subscription.plans.requestBusiness')}
                  </Link>
                )}
                {isBusiness && onRequest && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      onRequest(
                        current
                          ? { type: 'renewal', planCode: 'business', billingPeriod: period }
                          : { type: view?.plan.code === 'enterprise' ? 'downgrade' : 'upgrade', planCode: 'business', billingPeriod: period },
                      )
                    }
                    className="w-full rounded-lg bg-brand px-3 py-2 font-semibold text-white hover:bg-brand-dark disabled:opacity-60"
                  >
                    {current ? t('Subscription.actions.renew') : t('Subscription.plans.requestBusiness')}
                  </button>
                )}
                {plan.code === 'enterprise' && onRequest && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onRequest({ type: 'enterprise_quote', planCode: 'enterprise' })}
                    className="w-full rounded-lg border border-brand px-3 py-2 font-semibold text-brand hover:bg-brand-soft disabled:opacity-60"
                  >
                    {t('Subscription.plans.requestEnterprise')}
                  </button>
                )}
                {isBusiness && !current && !busy && <p className="mt-2 text-center text-xs text-muted">{t('Subscription.plans.noPaymentNow')}</p>}
                {busy && plan.code !== 'free' && <p className="mt-1 text-xs text-muted">{t('Subscription.plans.busy')}</p>}
              </div>
            </article>
          );
        })}
      </div>
      {!hasDiscount && (
        <p className="mt-3 text-sm text-muted">{t('Subscription.plans.noDiscount')}</p>
      )}
    </section>
  );
}

const ROWS: Array<{ key: string; cells: (plans: Record<string, PlanSummary | undefined>) => Record<string, Cell> }> = [
  {
    key: 'quota',
    cells: (p) => ({
      free: { text: String(p.free?.monthlyAnalysisQuota ?? '–') },
      business: { text: String(p.business?.monthlyAnalysisQuota ?? '–') },
      enterprise: { text: 'custom' },
    }),
  },
  {
    key: 'compare',
    cells: (p) => ({
      free: { text: String(p.free?.compareLimit ?? '–') },
      business: { text: String(p.business?.compareLimit ?? '–') },
      enterprise: { text: String(p.enterprise?.compareLimit ?? '–') },
    }),
  },
  { key: 'map', cells: () => ({ free: 'yes', business: 'yes', enterprise: 'yes' }) },
  { key: 'scoring', cells: () => ({ free: 'yes', business: 'yes', enterprise: 'yes' }) },
  { key: 'favorites', cells: () => ({ free: 'yes', business: 'yes', enterprise: 'yes' }) },
  { key: 'reports', cells: () => ({ free: 'yes', business: 'yes', enterprise: 'yes' }) },
  { key: 'sharing', cells: () => ({ free: 'no', business: 'yes', enterprise: 'yes' }) },
  {
    key: 'support',
    cells: (p) => ({
      free: { text: 'standard' },
      business: p.business?.features.includes('priority_help') ? { text: 'priority' } : { text: 'standard' },
      enterprise: { text: 'custom' },
    }),
  },
  { key: 'billing', cells: () => ({ free: { text: 'none' }, business: { text: 'monthlyYearly' }, enterprise: { text: 'agreed' } }) },
  { key: 'team', cells: () => ({ free: 'no', business: 'no', enterprise: 'planned' }) },
  { key: 'organization', cells: () => ({ free: 'no', business: 'no', enterprise: 'planned' }) },
  { key: 'integrations', cells: () => ({ free: 'no', business: 'no', enterprise: 'planned' }) },
];

export function PlanComparison({ plans, currentCode }: { plans: PlanSummary[]; currentCode?: string }) {
  const t = useTranslations() as Translate;
  const byCode = Object.fromEntries(plans.map((p) => [p.code, p]));
  const codes = ['free', 'business', 'enterprise'];
  const show = (cell: Cell, row: string) => {
    if (cell === 'yes') return <span aria-label={t('Subscription.compare.available')}>✓ <span className="sr-only">{t('Subscription.compare.available')}</span></span>;
    if (cell === 'no') return <span className="text-muted">– <span className="sr-only">{t('Subscription.compare.unavailable')}</span></span>;
    if (cell === 'planned') return <Badge tone="amber">{t('Subscription.compare.planned')}</Badge>;
    const isNumber = /^\d+$/.test(cell.text) || cell.text === '–';
    return isNumber ? cell.text : t(`Subscription.compare.values.${row}.${cell.text}`);
  };
  return (
    <section id="compare" aria-labelledby="sub-compare" className="scroll-mt-24 rounded-xl border border-line bg-surface p-5">
      <h2 id="sub-compare" className="text-lg font-bold">
        {t('Subscription.compare.title')}
      </h2>
      <p className="text-muted">{t('Subscription.compare.intro')}</p>
      <p className="mt-2 text-xs text-muted sm:hidden">{t('Subscription.compare.swipe')}</p>
      <div className="relative mt-3 overflow-x-auto" tabIndex={0} role="region" aria-label={t('Subscription.compare.title')}>
        <table className="w-full min-w-[30rem] border-collapse text-left">
          <thead>
            <tr>
              <th scope="col" className="sticky left-0 z-10 bg-surface p-2 text-sm text-muted">{t('Subscription.compare.feature')}</th>
              {codes.map((c) => (
                <th key={c} scope="col" className={`p-2 ${c === currentCode ? 'bg-brand-soft' : ''}`}>
                  {byCode[c]?.name ?? c}
                  {c === currentCode && <span className="ml-1 text-xs font-medium text-brand-dark">({t('Subscription.plans.currentBadge')})</span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ROWS.map((row) => {
              const cells = row.cells(byCode);
              return (
                <tr key={row.key} className="border-t border-line">
                  <th scope="row" className="sticky left-0 z-10 bg-surface p-2 font-medium">{t(`Subscription.compare.rows.${row.key}`)}</th>
                  {codes.map((c) => (
                    <td key={c} className={`p-2 ${c === currentCode ? 'bg-brand-soft/50' : ''}`}>{show(cells[c], row.key)}</td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-muted">{t('Subscription.compare.legend')}</p>
    </section>
  );
}
