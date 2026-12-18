'use client';

import type { UsageSummary } from '@where2open/contracts';
import { useTranslations } from 'next-intl';

export default function UsageMeter({ usage }: { usage: UsageSummary }) {
  const t = useTranslations('Subscription');
  const unlimited = usage.quota === null;
  const percent = unlimited ? 0 : Math.min(100, Math.round((usage.used / usage.quota!) * 100));
  const tone = percent >= 100 ? 'bg-danger' : percent >= 80 ? 'bg-amber' : 'bg-brand';
  return (
    <div>
      <p className="font-medium">
        {unlimited ? t('usedUnlimited', { used: usage.used }) : t('used', { used: usage.used, quota: usage.quota! })}
      </p>
      {!unlimited && (
        <div
          role="meter"
          aria-label={t('meterLabel')}
          aria-valuemin={0}
          aria-valuemax={usage.quota!}
          aria-valuenow={usage.used}
          className="mt-1 h-2.5 overflow-hidden rounded-full bg-canvas"
        >
          <div className={`h-full ${tone}`} style={{ width: `${percent}%` }} />
        </div>
      )}
      <p className="mt-1 text-xs text-muted">{t('resets', { date: new Date(usage.periodEnd).toLocaleDateString() })}</p>
    </div>
  );
}
