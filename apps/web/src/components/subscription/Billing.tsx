'use client';

import type { SubscriptionView } from '@where2open/contracts';
import { useQuery } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { billingApi } from '../../lib/api';
import type { Translate } from '../../lib/format';
import { Badge, ErrorBox, Spinner } from '../ui';
import { formatDate, formatMoney, PAYMENT_TONE } from './format';

export function BillingSection({ view }: { view: SubscriptionView }) {
  const t = useTranslations() as Translate;
  const locale = useLocale();
  const payments = useQuery({ queryKey: ['subscription', 'payments'], queryFn: billingApi.payments });
  const paid = view.plan.code !== 'free';
  return (
    <section id="billing" aria-labelledby="sub-billing" className="scroll-mt-24 rounded-xl border border-line bg-surface p-5">
      <h2 id="sub-billing" className="text-lg font-bold">
        {t('Subscription.billing.title')}
      </h2>
      <p className="mt-1 rounded-lg border border-dashed border-line p-3 text-muted">{t('Subscription.noPayment')}</p>
      {paid && (
        <dl className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <dt className="text-xs font-semibold uppercase text-muted">{t('Subscription.fact.billing')}</dt>
            <dd>{view.billingPeriod ? t(`Subscription.period.${view.billingPeriod}`) : '–'}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase text-muted">{t('Subscription.fact.agreed')}</dt>
            <dd>{view.agreedPrice !== null ? formatMoney(view.agreedPrice, view.currency, locale) : t('Subscription.billing.notSet')}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase text-muted">{t('Subscription.fact.payment')}</dt>
            <dd>
              <Badge tone={PAYMENT_TONE[view.paymentStatus]}>{t(`Subscription.payment.${view.paymentStatus}`)}</Badge>
            </dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase text-muted">{t('Subscription.fact.renewal')}</dt>
            <dd>{view.renewalDate ? formatDate(view.renewalDate, locale) : t('Subscription.fact.notRenewing')}</dd>
          </div>
        </dl>
      )}
      <h3 className="mt-4 font-semibold">{t('Subscription.billing.records')}</h3>
      {payments.isPending && <Spinner label={t('Common.loading')} />}
      {payments.isError && <ErrorBox message={t('Subscription.errors.load')} onRetry={() => payments.refetch()} />}
      {payments.data?.length === 0 && <p className="mt-1 rounded-lg bg-canvas p-3 text-muted">{t('Subscription.billing.none')}</p>}
      {payments.data && payments.data.length > 0 && (
        <div className="relative mt-2 overflow-x-auto" tabIndex={0} role="region" aria-label={t('Subscription.billing.records')}>
          <table className="w-full min-w-[30rem] text-left">
            <thead className="text-xs uppercase text-muted">
              <tr>
                <th scope="col" className="p-2">{t('Subscription.billing.date')}</th>
                <th scope="col" className="p-2">{t('Subscription.billing.amount')}</th>
                <th scope="col" className="p-2">{t('Subscription.billing.method')}</th>
                <th scope="col" className="p-2">{t('Subscription.billing.reference')}</th>
                <th scope="col" className="p-2">{t('Subscription.fact.payment')}</th>
              </tr>
            </thead>
            <tbody>
              {payments.data.map((p) => (
                <tr key={p.id} className="border-t border-line">
                  <td className="p-2">{formatDate(p.paidAt ?? p.createdAt, locale)}</td>
                  <td className="p-2">{formatMoney(p.amount, p.currency, locale)}</td>
                  <td className="p-2">{t(`Subscription.billing.methods.${p.method}`)}</td>
                  <td className="p-2">{p.reference ?? '–'}</td>
                  <td className="p-2">
                    <Badge tone={PAYMENT_TONE[p.status]}>{t(`Subscription.payment.${p.status}`)}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export function HistorySection() {
  const t = useTranslations() as Translate;
  const locale = useLocale();
  const history = useQuery({ queryKey: ['subscription', 'history'], queryFn: billingApi.history });
  return (
    <section id="history" aria-labelledby="sub-history" className="scroll-mt-24 rounded-xl border border-line bg-surface p-5">
      <h2 id="sub-history" className="text-lg font-bold">
        {t('Subscription.historyTitle')}
      </h2>
      {history.isPending && <Spinner label={t('Common.loading')} />}
      {history.isError && <ErrorBox message={t('Subscription.errors.load')} onRetry={() => history.refetch()} />}
      {history.data?.length === 0 && <p className="mt-2 rounded-lg bg-canvas p-3 text-muted">{t('Subscription.historyEmpty')}</p>}
      {history.data && history.data.length > 0 && (
        <ol className="mt-3 grid gap-3 border-l-2 border-line pl-4">
          {history.data.map((s) => (
            <li key={s.id}>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">{s.planName}</span>
                {s.billingPeriod && <span className="text-muted">· {t(`Subscription.period.${s.billingPeriod}`)}</span>}
                <Badge tone={s.status === 'active' ? 'teal' : s.status === 'suspended' ? 'danger' : 'neutral'}>
                  {t(`Subscription.subStatus.${s.status}`)}
                </Badge>
                <Badge tone={PAYMENT_TONE[s.paymentStatus]}>{t(`Subscription.payment.${s.paymentStatus}`)}</Badge>
              </div>
              <p className="text-sm text-muted">
                {formatDate(s.startsAt, locale)} → {formatDate(s.expiresAt, locale)}
                {s.agreedPrice !== null && ` · ${formatMoney(s.agreedPrice, s.currency, locale)}`}
                {s.requestId && ` · #${s.requestId.slice(0, 8)}`}
              </p>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
