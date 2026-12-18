'use client';

import { useTranslations } from 'next-intl';
import { FACTOR_ORDER } from '../../lib/rerank';
import { Badge } from '../ui';

interface Props {
  weights: Record<string, number>;
  original: Record<string, number>;
  changed: boolean;
  onChange: (next: Record<string, number>) => void;
}

/** What-if weights. They re-rank the stored cells in the browser; the saved analysis is not changed. */
export default function WeightSliders({ weights, original, changed, onChange }: Props) {
  const t = useTranslations('Results.weights');
  const factors = useTranslations('Factors');
  const total = FACTOR_ORDER.reduce((sum, k) => sum + (weights[k] ?? 0), 0);
  return (
    <section aria-labelledby="weights-title" className="rounded-xl border border-line bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 id="weights-title" className="text-lg font-semibold">
            {t('title')}
          </h2>
          {changed && <Badge tone="amber">{t('preview')}</Badge>}
        </div>
        <button
          type="button"
          disabled={!changed}
          onClick={() => onChange({ ...original })}
          className="rounded-lg border border-line bg-surface px-3 py-1.5 font-semibold hover:bg-brand-soft disabled:opacity-50"
        >
          {t('reset')}
        </button>
      </div>
      <p className="mt-1 text-sm text-muted">{changed ? t('previewNote') : t('intro')}</p>
      <ul className="mt-3 grid gap-3 sm:grid-cols-2">
        {FACTOR_ORDER.map((k) => {
          const value = weights[k] ?? 0;
          const share = total > 0 ? Math.round((value / total) * 100) : 0;
          return (
            <li key={k}>
              <label className="grid gap-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="font-medium">{factors(k)}</span>
                  <span className="text-xs text-muted">{t('share', { value, share })}</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={value}
                  aria-valuetext={t('share', { value, share })}
                  onChange={(e) => onChange({ ...weights, [k]: Number(e.target.value) })}
                  className="w-full accent-brand"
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
    </section>
  );
}
