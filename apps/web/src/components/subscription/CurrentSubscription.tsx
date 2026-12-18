'use client';

import type { SubscriptionView } from '@where2open/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { billingApi } from '../../lib/api';
import type { Translate } from '../../lib/format';
import ConfirmDialog from '../ConfirmDialog';
import { Badge, ErrorBox } from '../ui';
import { daysLeft, formatDate, formatMoney, PAYMENT_TONE, type RequestDraft } from './format';

const button = 'rounded-lg border border-line bg-surface px-3 py-2 font-semibold hover:bg-brand-soft';
const primary = 'rounded-lg bg-brand px-3 py-2 font-semibold text-white hover:bg-brand-dark';

export default function CurrentSubscription({
  view,
  onRequest,
}: {
  view: SubscriptionView;
  onRequest: (draft: Omit<RequestDraft, 'nonce'>) => void;
}) {
  const t = useTranslations() as Translate;
  const locale = useLocale();
  const client = useQueryClient();
  const nonRenewal = useMutation({
    mutationFn: (cancel: boolean) => billingApi.setNonRenewal(cancel),
    onSuccess: () => client.invalidateQueries({ queryKey: ['subscription'] }),
  });

  const paid = view.plan.code !== 'free';
  const open = view.pendingRequest;
  const lapsed = view.lapsed;
  const state = lapsed ? lapsed.status : 'active';
  const remaining = daysLeft(view.expiresAt);
  const renewPlan = lapsed ? lapsed.planCode : view.plan.code;
  const renewPeriod = view.billingPeriod ?? 'monthly';
  const statusKey = view.cancelAtPeriodEnd ? 'nonRenewing' : state;
  const statusTone = state === 'suspended' ? 'danger' : state === 'expired' ? 'amber' : view.cancelAtPeriodEnd ? 'amber' : 'teal';
  const planLabel = paid && view.billingPeriod ? `${view.plan.name}, ${t(`Subscription.period.${view.billingPeriod}`)}` : view.plan.name;

  return (
    <div className="flex flex-col rounded-xl border border-line bg-surface p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-bold">{t('Subscription.current', { plan: view.plan.name })}</h3>
        <Badge tone={statusTone}>{t(`Subscription.subStatus.${statusKey}`)}</Badge>
      </div>

      <div className="mt-3 grid gap-1 text-sm text-ink-soft">
        <p>{t('Subscription.summary.status', { status: t(`Subscription.subStatus.${statusKey}`), plan: planLabel })}</p>
        {paid ? (
          <>
            <p>
              {view.cancelAtPeriodEnd || !view.renewalDate
                ? t('Subscription.summary.ends', { date: formatDate(view.expiresAt, locale) })
                : t('Subscription.summary.renews', { date: formatDate(view.renewalDate, locale) })}
              {remaining !== null && ` (${t('Subscription.fact.days', { count: remaining })})`}
            </p>
            <p className="flex flex-wrap items-center gap-2">
              {t('Subscription.summary.payment')} <Badge tone={PAYMENT_TONE[view.paymentStatus]}>{t(`Subscription.payment.${view.paymentStatus}`)}</Badge>
              {view.agreedPrice !== null && <span>· {formatMoney(view.agreedPrice, view.currency, locale)}</span>}
            </p>
          </>
        ) : (
          <p>{t('Subscription.summary.resets', { date: formatDate(view.usage.periodEnd, locale) })}</p>
        )}
      </div>

      {lapsed && (
        <p role="status" className="mt-3 rounded-lg bg-amber-soft p-3 text-sm text-amber">
          {t(lapsed.status === 'suspended' ? 'Subscription.suspendedNote' : 'Subscription.lapsedNote', { plan: lapsed.planName })}
        </p>
      )}
      {view.inGrace && view.graceEndsAt && (
        <p role="status" className="mt-3 rounded-lg bg-amber-soft p-3 text-sm text-amber">
          {t('Subscription.graceNote', { date: formatDate(view.graceEndsAt, locale) })}
        </p>
      )}
      {open && (
        <p className="mt-3 rounded-lg border border-line bg-canvas p-3 text-sm">
          {t('Subscription.openRequest', { plan: open.planName, status: t(`Subscription.requestStatus.${open.status}`) })}{' '}
          <a href="#requests" className="font-semibold text-brand hover:underline">
            {t('Subscription.viewRequest')}
          </a>
          <span className="mt-1 block text-xs text-muted">{t('Subscription.stillEffective')}</span>
        </p>
      )}

      <div className="mt-auto flex flex-wrap gap-2 pt-4">
        {!paid && !lapsed && (
          <a href="#plans" className={primary}>
            {t('Subscription.actions.explore')}
          </a>
        )}
        {lapsed && !open && (
          <button type="button" className={primary} onClick={() => onRequest({ type: 'renewal', planCode: renewPlan as 'business', billingPeriod: renewPeriod })}>
            {t('Subscription.actions.renew')}
          </button>
        )}
        {lapsed && (
          <a href="#plans" className={button}>
            {t('Subscription.actions.explore')}
          </a>
        )}
        {paid && !open && (
          <>
            <button type="button" className={primary} onClick={() => onRequest({ type: 'renewal', planCode: renewPlan as 'business', billingPeriod: renewPeriod })}>
              {t('Subscription.actions.renew')}
            </button>
            <button type="button" className={button} onClick={() => onRequest({ type: view.plan.code === 'enterprise' ? 'downgrade' : 'upgrade', planCode: view.plan.code === 'enterprise' ? 'business' : 'enterprise' })}>
              {t('Subscription.actions.change')}
            </button>
          </>
        )}
        {paid && view.expiresAt && !view.cancelAtPeriodEnd && (
          <ConfirmDialog
            trigger={t('Subscription.actions.stopRenewing')}
            triggerClassName={button}
            title={t('Subscription.stopTitle')}
            body={t('Subscription.stopBody', { date: formatDate(view.expiresAt, locale) })}
            confirmLabel={t('Subscription.actions.stopRenewing')}
            cancelLabel={t('Common.cancel')}
            busy={nonRenewal.isPending}
            onConfirm={() => nonRenewal.mutate(true)}
          />
        )}
        {paid && view.cancelAtPeriodEnd && (
          <button type="button" className={button} disabled={nonRenewal.isPending} onClick={() => nonRenewal.mutate(false)}>
            {t('Subscription.actions.keepRenewing')}
          </button>
        )}
      </div>
      {nonRenewal.isError && (
        <div className="mt-3">
          <ErrorBox message={t('Subscription.errors.generic')} />
        </div>
      )}
    </div>
  );
}
