'use client';

import { useLocale, useTranslations } from 'next-intl';
import { Link } from '../../i18n/navigation';
import { useRunsSummary, useSubscription } from '../../lib/queries';

export default function PlanStrip() {
  const t = useTranslations('Dashboard');
  const tp = useTranslations('Subscription');
  const locale = useLocale();
  const plan = useSubscription().data;
  const summary = useRunsSummary().data;

  const usage = plan?.usage;
  const unlimited = usage?.quota === null;
  const percent = usage && !unlimited ? Math.min(100, Math.round((usage.used / usage.quota!) * 100)) : 0;
  const tone = percent >= 100 ? 'bg-danger' : percent >= 80 ? 'bg-amber' : 'bg-brand';

  const chips: Array<[string, number]> = summary
    ? [
        [t('tiles.total'), summary.total],
        [t('tiles.done'), summary.byStatus.done],
        [t('tiles.drafts'), summary.byStatus.draft],
        [t('tiles.inProgress'), summary.byStatus.queued + summary.byStatus.running],
        [t('tiles.failed'), summary.byStatus.failed],
      ]
    : [];

  return (
    <section
      aria-label={t('planStripLabel')}
      className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-xl border border-line bg-surface px-5 py-4"
    >
      {plan && usage && (
        <div className="flex min-w-0 items-center gap-3">
          <span className="whitespace-nowrap rounded-full border border-line px-2.5 py-0.5 text-xs font-medium text-ink-soft">
            {tp('planChip', { plan: tp(`planNames.${plan.plan.code}`) })}
          </span>
          <div className="min-w-0">
            <p className="text-xs text-ink-soft">
              {unlimited
                ? tp('usedUnlimited', { used: usage.used })
                : tp('used', { used: usage.used, quota: usage.quota! })}{' '}
              {t('resetsShort', { date: new Date(usage.periodEnd).toLocaleDateString(locale, { dateStyle: 'medium' }) })}
            </p>
            {!unlimited && (
              <div
                role="meter"
                aria-label={tp('meterLabel')}
                aria-valuemin={0}
                aria-valuemax={usage.quota!}
                aria-valuenow={usage.used}
                className="mt-1.5 h-1.5 w-64 max-w-full overflow-hidden rounded-full bg-line"
              >
                <div className={`h-full rounded-full ${tone}`} style={{ width: `${percent}%` }} />
              </div>
            )}
          </div>
        </div>
      )}

      {chips.length > 0 && (
        <ul
          aria-label={t('tiles.label')}
          className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-full bg-canvas px-4 py-1.5 text-xs text-ink-soft"
        >
          {chips.map(([label, value]) => (
            <li key={label}>
              <strong className="text-ink">{value}</strong> {label}
            </li>
          ))}
        </ul>
      )}

      {plan && (
        <p className="ml-auto flex items-center gap-2 text-sm">
          <Link href="/subscription" className="font-semibold text-brand">
            {t('managePlan')} →
          </Link>
          {plan.plan.code !== 'enterprise' && (
            <>
              <span className="text-muted">{t('or')}</span>
              <Link href="/subscription" className="font-semibold text-brand">
                {t('upgrade')}
              </Link>
            </>
          )}
        </p>
      )}
    </section>
  );
}
