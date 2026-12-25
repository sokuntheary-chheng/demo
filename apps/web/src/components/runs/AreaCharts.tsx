'use client';

import { useTranslations } from 'next-intl';
import { byKhan, histogram, TIERS, type Area } from '../../lib/areaCells';
import { useDisplay } from '../../lib/use-display';
import { Section } from '../ui';

const FILL = { strong: 'bg-teal', good: 'bg-brand', fair: 'bg-amber', weak: 'bg-danger' };

export default function AreaCharts({ areas, khanName }: { areas: Area[]; khanName: (code: string | null) => string }) {
  const t = useTranslations('Results.areas');
  const tiers = useTranslations('Results.tiers');
  const display = useDisplay();
  const bins = histogram(areas);
  const tallest = Math.max(1, ...bins);
  const khans = byKhan(areas);
  const largest = Math.max(1, ...khans.map((k) => k.total));
  const band = (i: number) => (i === 9 ? '90–100' : `${i * 10}–${i * 10 + 9}`);

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Section title={t('distributionTitle')}>
        <p className="text-xs text-muted">{t('distributionNote', { count: areas.length })}</p>
        <ul aria-label={t('distributionTitle')} className="mt-3 flex h-48 items-stretch gap-0.5">
          {bins.map((n, i) => (
            <li key={i} title={t('band', { band: band(i), count: n })} className="flex min-w-0 flex-1 flex-col items-center justify-end gap-1">
              <span className="sr-only">{t('band', { band: band(i), count: n })}</span>
              <span aria-hidden className="text-[10px] tabular-nums text-ink-soft">
                {n ? display.number(n) : ''}
              </span>
              <span aria-hidden className="w-full rounded-t bg-brand" style={{ height: `${(n / tallest) * 75}%` }} />
              <span aria-hidden className="whitespace-nowrap text-[9px] tabular-nums text-muted">
                {i * 10}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-1 text-center text-xs text-muted">{t('scoreAxis')}</p>
      </Section>

      {khans.some((k) => k.khan !== null) && (
        <Section title={t('byKhanTitle')}>
          <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
            {TIERS.map((tier) => (
              <li key={tier} className="inline-flex items-center gap-1">
                <span aria-hidden className={`h-2.5 w-2.5 rounded-sm ${FILL[tier]}`} />
                {tiers(tier)}
              </li>
            ))}
          </ul>
          <ul className="mt-3 grid gap-2">
            {khans.map((k) => (
              <li key={k.khan ?? 'unknown'} className="grid grid-cols-[8.5rem_minmax(0,1fr)_3.5rem] items-center gap-2 text-sm">
                <span className="truncate">{khanName(k.khan)}</span>
                <span
                  role="img"
                  aria-label={t('khanBar', { strong: k.strong, good: k.good, fair: k.fair, weak: k.weak })}
                  title={t('khanBar', { strong: k.strong, good: k.good, fair: k.fair, weak: k.weak })}
                  className="flex h-4 gap-0.5"
                >
                  {TIERS.filter((tier) => k[tier] > 0).map((tier) => (
                    <span key={tier} className={`rounded-sm ${FILL[tier]}`} style={{ width: `${(k[tier] / largest) * 100}%` }} />
                  ))}
                </span>
                <span className="text-right tabular-nums">{display.number(k.total)}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}
