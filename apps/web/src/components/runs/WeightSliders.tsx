'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useDisplay } from '../../lib/use-display';
import { FACTOR_ORDER } from '../../lib/rerank';
import { Badge } from '../ui';

export interface WeightStats {
  scored: number;
  best: number;
  median: number;
}

interface Props {
  weights: Record<string, number>;
  original: Record<string, number>;
  changed: boolean;
  onChange: (next: Record<string, number>) => void;
  stats?: WeightStats | null;
  /** How many sites the best and median scores were taken from. */
  statsCount?: number;
}

function startsOpen(): boolean {
  return typeof window === 'undefined' || window.matchMedia('(min-width: 1024px)').matches;
}

/** What-if weights. They re-rank the stored cells in the browser; the saved analysis is not changed. */
export default function WeightSliders({ weights, original, changed, onChange, stats = null, statsCount = 0 }: Props) {
  const t = useTranslations('Results.weights');
  const factors = useTranslations('Factors');
  const display = useDisplay();
  const [open, setOpen] = useState(startsOpen);
  const total = FACTOR_ORDER.reduce((sum, k) => sum + (weights[k] ?? 0), 0);
  return (
    <section
      aria-labelledby="weights-title"
      className={`rounded-xl border p-4 transition-colors ${
        changed ? 'border-amber/50 bg-amber-soft' : 'border-line bg-surface'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="weights-title" className="text-base font-semibold">
            {t('title')}
          </h2>
          {changed && <Badge tone="amber">{t('preview')}</Badge>}
        </div>
        <button
          type="button"
          aria-expanded={open}
          aria-controls="weights-body"
          aria-label={open ? t('hide') : t('show')}
          onClick={() => setOpen((v) => !v)}
          className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-line bg-surface text-ink-soft hover:bg-brand-soft xl:hidden"
        >
          <svg
            aria-hidden
            viewBox="0 0 20 20"
            width="16"
            height="16"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={open ? 'rotate-180' : ''}
          >
            <path d="m5 8 5 5 5-5" />
          </svg>
        </button>
      </div>

      <div id="weights-body" className={open ? 'mt-3' : 'mt-3 hidden xl:block'}>
        <p className="text-sm text-muted">{changed ? t('previewNote') : t('intro')}</p>
        <button
          type="button"
          disabled={!changed}
          onClick={() => onChange({ ...original })}
          className="mt-3 w-full rounded-lg border border-line bg-surface px-3 py-1.5 text-sm font-semibold hover:bg-brand-soft disabled:opacity-50"
        >
          {t('reset')}
        </button>
        <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-5 xl:grid-cols-1 xl:gap-3">
          {FACTOR_ORDER.map((k) => {
            const value = weights[k] ?? 0;
            const share = total > 0 ? Math.round((value / total) * 100) : 0;
            return (
              <li key={k}>
                <label className="grid gap-1">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="text-sm font-medium">{factors(k)}</span>
                    <span aria-hidden className="text-xs font-semibold tabular-nums text-ink-soft">
                      {share}%
                    </span>
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={value}
                    aria-valuetext={t('share', { value, share })}
                    onChange={(e) => onChange({ ...weights, [k]: Number(e.target.value) })}
                    className="h-6 w-full accent-brand"
                  />
                </label>
              </li>
            );
          })}
        </ul>
        {total === 0 && (
          <p role="alert" className="mt-2 text-danger">
            {t('allZero')}
          </p>
        )}

        {stats && (
          <>
            <dl className="mt-4 grid gap-1.5 rounded-lg bg-canvas p-3 text-sm">
              <div className="flex justify-between gap-2">
                <dt className="text-muted">{t('scored')}</dt>
                <dd className="font-semibold tabular-nums">{display.number(stats.scored)}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-muted">{t('best')}</dt>
                <dd className="font-semibold tabular-nums">{Math.round(stats.best)}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-muted">{t('median')}</dt>
                <dd className="font-semibold tabular-nums">{Math.round(stats.median)}</dd>
              </div>
            </dl>
            <p className="mt-1.5 text-xs text-muted">
              {t(changed ? 'statsNotePreview' : 'statsNote', { count: display.number(statsCount) })}
            </p>
          </>
        )}
      </div>
    </section>
  );
}
