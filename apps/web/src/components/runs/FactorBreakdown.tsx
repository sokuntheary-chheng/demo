'use client';

import { useTranslations } from 'next-intl';
import type { Translate } from '../../lib/format';
import { factorBreakdown } from '../../lib/factorBreakdown';
import { rawFigure } from '../../lib/figures';
import type { AnalysisResult, FactorKey } from '../../lib/types';
import { useDisplay } from '../../lib/use-display';
import { Section } from '../ui';

const PART_KEYS = ['measures', 'why', 'data', 'limits'] as const;

export default function FactorBreakdown({ result }: { result: AnalysisResult }) {
  const t = useTranslations() as Translate;
  const display = useDisplay();
  const breakdown = factorBreakdown(result);
  const points = (n: number) => display.number(Math.round(n * 10) / 10);
  const measured = (k: FactorKey) => {
    const n = rawFigure(k, result.factors[k].raw);
    if (n === null) return '–';
    const value = display.number(Math.round(n));
    return `${k === 'accessibility' ? t('Results.areas.metres', { value }) : value} ${t(`Results.figureWord.${k}`)}`;
  };

  return (
    <Section title={t('Breakdown.title')}>
      <p className="text-sm text-ink-soft">{t('Breakdown.intro')}</p>
      <table className="mt-3 w-full text-left text-sm">
        <caption className="sr-only">{t('Breakdown.title')}</caption>
        <thead>
          <tr className="text-xs uppercase text-muted">
            <th scope="col" className="py-1 pr-3">{t('Breakdown.colFactor')}</th>
            <th scope="col" className="py-1 pr-3 text-right">{t('Breakdown.colMeasured')}</th>
            <th scope="col" className="py-1 pr-3 text-right">{t('Breakdown.colScore')}</th>
            <th scope="col" className="py-1 pr-3 text-right">{t('Breakdown.colShare')}</th>
            <th scope="col" className="py-1 text-right">{t('Breakdown.colPoints')}</th>
          </tr>
        </thead>
        <tbody>
          {breakdown.rows.map((row) => (
            <tr key={row.key} className="border-t border-line">
              <th scope="row" className="py-1.5 pr-3 font-medium">{t(`Factors.${row.key}`)}</th>
              <td className="py-1.5 pr-3 text-right font-semibold tabular-nums">{measured(row.key)}</td>
              <td className="py-1.5 pr-3 text-right tabular-nums">{row.score === null ? t('Analysis.leftOut') : row.score}</td>
              <td className="py-1.5 pr-3 text-right tabular-nums">{row.status === 'ok' ? `${Math.round(row.share * 100)}%` : '–'}</td>
              <td className="py-1.5 text-right font-semibold tabular-nums">{row.points === null ? '–' : points(row.points)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t border-line font-semibold">
            <th scope="row" className="py-1.5 pr-3">{t('Breakdown.total')}</th>
            <td colSpan={3} className="py-1.5 pr-3 text-right text-xs font-normal text-muted">{t('Breakdown.totalNote')}</td>
            <td className="py-1.5 text-right tabular-nums">{breakdown.points === null ? '–' : points(breakdown.points)}</td>
          </tr>
        </tfoot>
      </table>
      {breakdown.missing.length > 0 && (
        <p className="mt-2 text-xs text-amber">
          {t('Breakdown.leftOut', { factors: breakdown.missing.map((k) => t(`Factors.${k}`)).join(', ') })}
        </p>
      )}
      <div className="mt-3 space-y-2">
        {breakdown.rows.map((row) => (
          <details key={row.key} className="rounded-lg border border-line px-3 py-2">
            <summary className="cursor-pointer font-medium">{t('Breakdown.about', { factor: t(`Factors.${row.key}`) })}</summary>
            <dl className="mt-2 grid gap-2 text-sm md:grid-cols-2">
              {PART_KEYS.map((part) => (
                <div key={part}>
                  <dt className="text-xs font-semibold uppercase text-muted">{t(`Breakdown.part.${part}`)}</dt>
                  <dd className="text-ink-soft">{t(`Breakdown.factor.${row.key}.${part}`)}</dd>
                </div>
              ))}
            </dl>
          </details>
        ))}
      </div>
    </Section>
  );
}
