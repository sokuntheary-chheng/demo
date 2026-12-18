'use client';

import type { SubscriptionView, UsageState } from '@where2open/contracts';
import { useLocale, useTranslations } from 'next-intl';
import { Link } from '../../i18n/navigation';
import type { Translate } from '../../lib/format';
import { formatDate } from './format';

const BAR = { normal: 'bg-brand', high: 'bg-amber', critical: 'bg-amber', exhausted: 'bg-danger' } as const;
const NOTE = {
  normal: '',
  high: 'bg-amber-soft text-amber',
  critical: 'bg-amber-soft text-amber',
  exhausted: 'bg-danger-soft text-danger',
} as const;

export default function UsageOverview({ view }: { view: SubscriptionView }) {
  const t = useTranslations() as Translate;
  const locale = useLocale();
  const { usage } = view;
  const state: UsageState = usage.state;
  const unlimited = usage.quota === null;
  return (
    <div className="flex flex-col rounded-xl border border-line bg-surface p-5">
      <h3 className="text-base font-bold">{t('Subscription.usage.title')}</h3>
      <div className="mt-3 flex flex-wrap items-baseline justify-between gap-2">
        <p className="font-semibold">
          {unlimited
            ? t('Subscription.usage.usedUnlimited', { used: usage.used })
            : t('Subscription.usage.line', { used: usage.used, quota: usage.quota ?? 0, percent: usage.percent ?? 0 })}
        </p>
        {!unlimited && <p className="text-sm text-muted">{t('Subscription.usage.left', { remaining: usage.remaining ?? 0 })}</p>}
      </div>
      {!unlimited && (
        <div
          role="meter"
          aria-label={t('Subscription.meterLabel')}
          aria-valuemin={0}
          aria-valuemax={usage.quota ?? 0}
          aria-valuenow={usage.used}
          aria-valuetext={t(`Subscription.usage.state.${state}`)}
          className="mt-2 h-2.5 overflow-hidden rounded-full bg-canvas"
        >
          <div className={`h-full ${BAR[state]}`} style={{ width: `${usage.percent ?? 0}%` }} />
        </div>
      )}
      <p className="mt-2 text-xs text-muted">{t('Subscription.usage.resetsOn', { date: formatDate(usage.periodEnd, locale) })}</p>
      {state !== 'normal' && (
        <p role="status" className={`mt-3 rounded-lg p-3 text-sm ${NOTE[state]}`}>
          {t(`Subscription.usage.note.${state}`)}{' '}
          <a href="#plans" className="font-semibold underline">
            {t('Subscription.usage.upgrade')}
          </a>
        </p>
      )}
      <div className="mt-auto border-t border-line pt-3 text-xs text-muted">
        <p>{t('Subscription.usage.rule')}</p>
        <Link href="/dashboard" className="mt-1 inline-block font-semibold text-brand hover:underline">
          {t('Subscription.usage.historyLink')}
        </Link>
      </div>
    </div>
  );
}
