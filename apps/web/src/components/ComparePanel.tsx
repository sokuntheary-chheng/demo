'use client';

import { rankByWeights, type FactorKey as PkgKey, type Weights } from '@where2open/scoring';
import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useState } from 'react';
import { scoreBand, type Translate } from '../lib/format';
import type { Site } from '../lib/sites';
import { FACTOR_KEYS, type ComparisonResult } from '../lib/types';
import { Badge, EmptyState, ErrorBox, Section, Spinner } from './ui';

export interface CompareState {
  status: 'idle' | 'loading' | 'ready' | 'error';
  data?: ComparisonResult;
  error?: string;
}

interface Props {
  selected: Site[];
  state: CompareState;
  onCompare: () => void;
  onFocus: (key: string) => void;
}

const BAND = { high: 'text-teal', mid: 'text-brand', low: 'text-amber', none: 'text-muted' } as const;

export default function ComparePanel({ selected, state, onCompare, onFocus }: Props) {
  const t = useTranslations() as Translate;
  const letterOf = (analysisId: string) => selected.find((s) => s.result?.id === analysisId)?.letter ?? '?';
  const keyOf = (analysisId: string) => selected.find((s) => s.result?.id === analysisId)?.key;

  const stored = state.data;
  const [weights, setWeights] = useState<Weights | null>(null);
  useEffect(() => {
    setWeights(stored ? ({ ...stored.weights } as Weights) : null);
  }, [stored]);

  const whatIf = useMemo(() => {
    if (!stored || !weights) return null;
    const total = Object.values(weights).reduce((a, b) => a + b, 0);
    if (total <= 0) return null;
    return rankByWeights(
      stored.items.map((i) => ({
        id: i.analysisId,
        factors: Object.fromEntries(FACTOR_KEYS.map((k) => [k, i.factors[k].score])) as Record<PkgKey, number | null>,
      })),
      weights,
    );
  }, [stored, weights]);

  const changed = stored && weights && FACTOR_KEYS.some((k) => weights[k] !== stored.weights[k]);

  return (
    <div className="space-y-3">
      <Section title={t('Compare.title')}>
        {selected.length < 2 ? (
          <EmptyState title={t('Compare.pickTitle')}>{t('Compare.pickBody', { count: selected.length })}</EmptyState>
        ) : (
          <div>
            <p className="text-ink-soft">
              {t('Compare.selectedPins', { pins: selected.map((s) => s.letter).join(', ') })}
            </p>
            <button
              type="button"
              onClick={onCompare}
              disabled={state.status === 'loading'}
              className="mt-3 rounded-lg bg-brand px-4 py-2 font-semibold text-white hover:bg-brand-dark disabled:opacity-60"
            >
              {t('Compare.compareButton', { count: selected.length })}
            </button>
          </div>
        )}
        {state.status === 'loading' && (
          <div className="mt-3">
            <Spinner label={t('Compare.comparing')} />
          </div>
        )}
        {state.status === 'error' && (
          <div className="mt-3">
            <ErrorBox message={state.error ?? t('Workbench.compareFailed')} onRetry={onCompare} />
          </div>
        )}
      </Section>

      {stored && state.status === 'ready' && (
        <>
          <Section title={t('Compare.storedRanking')} aside={<Badge tone="brand">{t('Analysis.calculated')}</Badge>}>
            <div className="overflow-x-auto">
              <table className="w-full table-fixed text-left text-xs">
                <caption className="sr-only">{t('Compare.tableCaption')}</caption>
                <thead>
                  <tr className="border-b border-line text-xs text-muted">
                    <th scope="col" className="w-6 py-1">
                      {t('Compare.colRank')}
                    </th>
                    <th scope="col" className="w-[84px] py-1">
                      {t('Compare.colPin')}
                    </th>
                    <th scope="col" className="w-11 py-1 text-right">
                      {t('Compare.colTotal')}
                    </th>
                    {FACTOR_KEYS.map((k) => (
                      <th key={k} scope="col" className="py-1 text-right" title={t(`Factors.${k}`)}>
                        <abbr title={t(`Factors.${k}`)} className="no-underline">
                          {t(`FactorsShort.${k}`)}
                        </abbr>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {stored.items.map((i) => (
                    <tr key={i.analysisId} className="border-b border-line last:border-0">
                      <td className="py-2 font-bold tabular-nums">{i.rank}</td>
                      <td className="py-2 pr-1">
                        <button
                          type="button"
                          onClick={() => {
                            const k = keyOf(i.analysisId);
                            if (k) onFocus(k);
                          }}
                          className="font-semibold text-brand underline"
                        >
                          {letterOf(i.analysisId)}
                        </button>
                        <span className="block truncate text-muted">{i.khan?.name ?? t('Compare.noKhan')}</span>
                      </td>
                      <td className="py-2 text-right font-bold tabular-nums">
                        {i.total ?? '–'}
                        {i.gapToLeader ? (
                          <span className="block text-xs font-normal text-muted">-{i.gapToLeader}</span>
                        ) : null}
                      </td>
                      {FACTOR_KEYS.map((k) => {
                        const f = i.factors[k];
                        return (
                          <td key={k} className={`py-2 text-right tabular-nums ${BAND[scoreBand(f.score)]}`}>
                            {f.score ?? <span className="text-xs text-muted">{t('Common.noData')}</span>}
                            {f.gapToLeader ? <span className="block text-xs text-muted">-{f.gapToLeader}</span> : null}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-ink-soft">
              {stored.notes.map((n) => (
                <li key={n.code}>{n.message}</li>
              ))}
            </ul>
          </Section>

          <Section title={t('Compare.whatIfTitle')} aside={<Badge tone="amber">{t('Compare.whatIfBadge')}</Badge>}>
            <p className="mb-3 text-xs text-muted">{t('Compare.whatIfHelp')}</p>
            {weights && (
              <ul className="space-y-2">
                {FACTOR_KEYS.map((k) => (
                  <li key={k}>
                    <label htmlFor={`w-${k}`} className="flex justify-between text-xs font-semibold text-ink-soft">
                      <span>{t(`Factors.${k}`)}</span>
                      <span className="tabular-nums">{weights[k]}</span>
                    </label>
                    <input
                      id={`w-${k}`}
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={weights[k]}
                      onChange={(e) => setWeights({ ...weights, [k]: Number(e.target.value) })}
                      className="w-full accent-brand"
                    />
                  </li>
                ))}
              </ul>
            )}
            <button
              type="button"
              onClick={() => stored && setWeights({ ...stored.weights } as Weights)}
              disabled={!changed}
              className="mt-2 rounded-md border border-line px-3 py-1 text-xs font-medium disabled:opacity-50"
            >
              {t('Compare.reset')}
            </button>
            {!whatIf && (
              <p role="alert" className="mt-2 text-xs text-danger">
                {t('Compare.needWeight')}
              </p>
            )}
            {whatIf && (
              <ol className="mt-3 space-y-1" aria-label={t('Compare.whatIfRanking')}>
                {whatIf.map((r) => (
                  <li key={r.id} className="flex items-center justify-between rounded-lg bg-canvas px-3 py-1.5">
                    <span>
                      <span className="mr-2 font-bold tabular-nums">{r.rank}.</span>
                      {t('Common.pin', { letter: letterOf(r.id) })}
                    </span>
                    <span className="font-bold tabular-nums">
                      {r.total ?? '–'}
                      {r.gapToLeader ? (
                        <span className="ml-2 text-xs font-normal text-muted">-{r.gapToLeader}</span>
                      ) : null}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </Section>
        </>
      )}
    </div>
  );
}
