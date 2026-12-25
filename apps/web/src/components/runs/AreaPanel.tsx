'use client';

import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import type { Area } from '../../lib/areaCells';
import { FACTOR_ORDER } from '../../lib/rerank';
import { useDisplay } from '../../lib/use-display';
import { areaFigure } from '../../lib/figures';
import type { FactorKey } from '../../lib/types';

interface Props {
  area: Area;
  title: string;
  khan: string;
  sangkat: string | null;
  hasCounts: boolean;
  radius: string | null;
  action: ReactNode;
}

/** What is stored for one scored area. A missing figure is shown as missing, never as zero. */
export default function AreaPanel({ area, title, khan, sangkat, hasCounts, radius, action }: Props) {
  const t = useTranslations('Results.areas');
  const factors = useTranslations('Factors');
  const display = useDisplay();
  const value = (n: number | null) => (n === null ? t('noData') : display.number(n));
  const figureWord = useTranslations('Results.figureName');
  const measured = (k: FactorKey) => {
    const n = areaFigure(k, area);
    if (n === null) return t(k === 'accessibility' ? 'noRoadNear' : 'noData');
    return k === 'accessibility' ? t('metres', { value: display.number(n) }) : display.number(n);
  };
  const counts: Array<[string, string]> = [
    [t('figures.busStops'), value(area.busStops)],
    [t('figures.roadLengthM'), area.roadLengthM === null ? t('noData') : t('metres', { value: display.number(area.roadLengthM) })],
  ];

  return (
    <section aria-label={t('panelLabel')} className="@container mt-2 rounded-xl border border-line bg-surface p-3 text-sm">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="min-w-0 truncate font-bold leading-7">{title}</h3>
        <span className="shrink-0 font-bold tabular-nums">{Math.round(area.score)}/100</span>
      </div>
      <p className="text-xs leading-6 text-muted">
        {khan}
      </p>
      {sangkat && <p className="text-xs leading-6 text-muted">{sangkat}</p>}

      {hasCounts && <p className="mt-2 text-xs font-semibold leading-6 text-ink-soft">{t('within', { radius: radius ?? '' })}</p>}
      <dl className="mt-2 grid grid-cols-1 gap-x-6 gap-y-2 leading-7 @md:grid-cols-2">
        {FACTOR_ORDER.map((k) => (
          <div key={k} className="flex items-start justify-between gap-3">
            <dt className="min-w-0 text-ink-soft">{hasCounts ? figureWord(k) : t('factorScore', { factor: factors(k) })}</dt>
            <dd className="shrink-0 text-right tabular-nums">
              {hasCounts && <span className="mr-2 font-bold">{measured(k)}</span>}
              <span className="text-muted">
                {typeof area.factors[k] === 'number' ? `${Math.round(area.factors[k]!)}/100` : t('noData')}
              </span>
            </dd>
          </div>
        ))}
        {hasCounts &&
          counts.map(([label, text]) => (
            <div key={label} className="flex items-start justify-between gap-3">
              <dt className="min-w-0 text-ink-soft">{label}</dt>
              <dd className="shrink-0 text-right tabular-nums">{text}</dd>
            </div>
          ))}
      </dl>

      <p className="mt-2 text-xs leading-6 text-muted">{t('notProperty')}</p>
      <div className="mt-2">{action}</div>
    </section>
  );
}
