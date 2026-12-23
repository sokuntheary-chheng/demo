'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { Link } from '../../i18n/navigation';
import { confidenceText, evidenceText, scoreBand, type Translate } from '../../lib/format';
import { useAnalysis, useCatchments, useRunResults, useSavedSite, useSaveSite } from '../../lib/queries';
import { factorLists } from '../../lib/clientFactors';
import { parseMoney } from '../../lib/wizard';
import { FACTOR_KEYS } from '../../lib/types';
import { useDisplay } from '../../lib/use-display';
import { FactorBar, Nearby } from '../AnalysisPanel';
import PairBars from '../charts/PairBars';
import { Badge, ErrorBox, Section, Spinner } from '../ui';
import { useCompare } from '../shell/CompareTray';
import AdvisorPanel from './AdvisorPanel';
import FactorBreakdown from './FactorBreakdown';
import SiteArea from './SiteArea';

function SavePanel({ analysisId }: { analysisId: string }) {
  const t = useTranslations('Details.save');
  const saved = useSavedSite(analysisId);
  const save = useSaveSite(analysisId);
  const [note, setNote] = useState('');
  const [message, setMessage] = useState<'saved' | 'removed' | null>(null);
  const edited = useRef(false);

  useEffect(() => {
    if (saved.data && !edited.current) setNote(saved.data.note ?? '');
  }, [saved.data]);

  return (
    <Section title={t('title')} aside={saved.data?.saved ? <Badge tone="teal">{t('savedBadge')}</Badge> : undefined}>
      <label className="grid gap-1">
        <span className="font-medium text-ink-soft">{t('note')}</span>
        <textarea
          rows={3}
          maxLength={2000}
          value={note}
          placeholder={t('placeholder')}
          onChange={(e) => {
            edited.current = true;
            setNote(e.target.value);
            setMessage(null);
          }}
          className="rounded-lg border border-line bg-surface px-3 py-2"
        />
      </label>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={save.isPending}
          onClick={async () => {
            await save.mutateAsync({ note }).catch(() => undefined);
            setMessage('saved');
          }}
          className="rounded-lg bg-brand px-4 py-2 font-semibold text-white hover:bg-brand-dark disabled:opacity-60"
        >
          {saved.data?.saved ? t('update') : t('save')}
        </button>
        {saved.data?.saved && (
          <button
            type="button"
            disabled={save.isPending}
            onClick={async () => {
              await save.mutateAsync(null).catch(() => undefined);
              setNote('');
              setMessage('removed');
            }}
            className="rounded-lg border border-line bg-surface px-4 py-2 font-semibold hover:bg-brand-soft disabled:opacity-60"
          >
            {t('remove')}
          </button>
        )}
        <span role="status" className="text-teal">
          {save.isError ? (
            <span className="text-danger">{t('failed')}</span>
          ) : message === 'saved' ? (
            t('done')
          ) : message === 'removed' ? (
            t('removedDone')
          ) : (
            ''
          )}
        </span>
      </div>
      <p className="mt-2 text-xs text-muted">{t('private')}</p>
    </Section>
  );
}

function CostCheck({
  analysisId,
  budget,
}: {
  analysisId: string;
  budget: { min?: number; max?: number; currency: string } | undefined;
}) {
  const t = useTranslations('CostCheck');
  const display = useDisplay();
  const key = `w2o-cost-${analysisId}`;
  const [text, setText] = useState('');

  useEffect(() => {
    try {
      setText(window.localStorage.getItem(key) ?? '');
    } catch {
      setText('');
    }
  }, [key]);

  function change(next: string) {
    setText(next);
    try {
      if (next.trim()) window.localStorage.setItem(key, next);
      else window.localStorage.removeItem(key);
    } catch {
      /* storage can be blocked; the figure then lasts until the page is left */
    }
  }

  const hasBudget = budget !== undefined && (budget.min !== undefined || budget.max !== undefined);
  const value = parseMoney(text);
  const money = (n: number) => `${display.number(n)} ${budget?.currency ?? ''}`.trim();
  let verdict: { tone: 'teal' | 'amber' | 'neutral'; text: string } | null = null;
  if (hasBudget && typeof value === 'number') {
    if (budget.max !== undefined && value > budget.max) {
      verdict = { tone: 'amber', text: t('above', { amount: money(value - budget.max) }) };
    } else if (budget.min !== undefined && value < budget.min) {
      verdict = { tone: 'neutral', text: t('below', { amount: money(budget.min - value) }) };
    } else {
      verdict = { tone: 'teal', text: t('inside') };
    }
  }

  return (
    <Section title={t('title')} aside={<Badge>{t('yours')}</Badge>}>
      {!hasBudget ? (
        <p className="text-ink-soft">{t('noBudget')}</p>
      ) : (
        <div className="grid gap-2">
          <p className="text-sm text-ink-soft">
            {t('budgetIs', {
              min: budget.min === undefined ? '–' : money(budget.min),
              max: budget.max === undefined ? '–' : money(budget.max),
            })}
          </p>
          <label htmlFor={`${key}-input`} className="text-sm font-medium text-ink-soft">
            {t('label', { currency: budget.currency })}
          </label>
          <input
            id={`${key}-input`}
            inputMode="decimal"
            value={text}
            aria-invalid={value === 'invalid' ? true : undefined}
            aria-describedby={`${key}-hint`}
            onChange={(e) => change(e.target.value)}
            className="w-full max-w-xs rounded-lg border border-line bg-surface px-3 py-2"
          />
          {value === 'invalid' && (
            <p role="alert" className="text-sm text-danger">
              {t('invalid')}
            </p>
          )}
          {verdict && (
            <p aria-live="polite" className="flex flex-wrap items-center gap-2">
              <Badge tone={verdict.tone}>{verdict.text}</Badge>
            </p>
          )}
          <p id={`${key}-hint`} className="text-xs text-muted">
            {t('hint')}
          </p>
        </div>
      )}
    </Section>
  );
}

export default function SiteDetails({ runId, analysisId }: { runId: string; analysisId: string }) {
  const t = useTranslations() as Translate;
  const display = useDisplay();
  const nf = display.prefs.numberFormat;
  const factors = useTranslations('Factors');
  const analysis = useAnalysis(analysisId);
  const catchments = useCatchments(analysisId);
  const results = useRunResults(runId, true);
  const compare = useCompare();

  if (analysis.isPending)
    return (
      <div className="p-6">
        <Spinner label={t('Common.loading')} />
      </div>
    );
  if (analysis.isError || !analysis.data) {
    return (
      <div className="mx-auto max-w-xl space-y-3 p-6">
        <ErrorBox message={t('Details.notFound')} />
        <Link href={`/analyses/${runId}`} className="font-semibold text-brand">
          {t('Details.back')}
        </Link>
      </div>
    );
  }

  const r = analysis.data;
  const rank = results.data?.sites.find((s) => s.analysisId === analysisId)?.rank;
  const isMine = results.data?.existing?.analysisId === analysisId;
  const scores = Object.fromEntries(FACTOR_KEYS.map((k) => [k, r.factors[k].score]));
  const lists = factorLists(scores);
  const tone = r.confidence === 'high' ? 'teal' : r.confidence === 'medium' ? 'amber' : 'danger';
  const near = catchments.data?.find((c) => c.radiusM === 500);
  const wide = catchments.data?.find((c) => c.radiusM === 1000);
  const fmt = (n: number | null | undefined) =>
    n === null || n === undefined ? t('Common.noData') : display.number(n);
  const title = isMine ? t('Details.yourLocation') : rank ? t('Details.siteRank', { rank }) : t('Details.siteOther');

  return (
    <div className="mx-auto max-w-4xl space-y-4 p-6">
      <Link href={`/analyses/${runId}`} className="text-sm font-semibold text-brand">
        ← {t('Details.back')}
      </Link>

      <Section
        title={title}
        aside={
          <span className="flex items-center gap-2">
            {rank ? <Badge tone="brand">{t('Details.rank', { rank })}</Badge> : null}
            <button
              type="button"
              aria-pressed={compare.has(analysisId)}
              disabled={!compare.has(analysisId) && compare.full}
              onClick={() => compare.toggle(analysisId)}
              className={`rounded-md border px-3 py-1 text-xs font-semibold ${compare.has(analysisId) ? 'border-teal bg-teal-soft text-teal' : 'border-line hover:bg-brand-soft'} disabled:opacity-50`}
            >
              {compare.has(analysisId) ? t('Details.inCompare') : t('Details.addToCompare')}
            </button>
          </span>
        }
      >
        <p className="text-muted">
          {r.khan ? r.khan.name : t('Analysis.outsideKhans')} · {r.businessType.name} · {r.radiusM} m ·{' '}
          <span className="tabular-nums">
            {r.location.lat.toFixed(4)}, {r.location.lng.toFixed(4)}
          </span>
        </p>
        <div className="mt-3 flex items-end gap-3">
          <p
            aria-label={
              r.total === null ? t('Analysis.noScoreLabel') : t('Analysis.suitabilityLabel', { score: r.total })
            }
            className="text-5xl font-extrabold leading-none tabular-nums"
          >
            {r.total ?? '–'}
            <span className="text-lg font-semibold text-muted">/100</span>
          </p>
          <div className="pb-1">
            <Badge tone={tone}>{t('Analysis.confidence', { level: r.confidence })}</Badge>
            <p className="mt-1 text-xs text-muted">{confidenceText(t, r.confidenceReason)}</p>
          </div>
        </div>
        <p className="mt-2 text-xs text-muted">
          <Badge tone="brand">{t('Analysis.calculated')}</Badge>{' '}
          {t('Analysis.calculatedNote', { model: r.modelVersion })}
        </p>
        {scoreBand(r.total) === 'none' && <p className="mt-2 text-danger">{t('Analysis.noFactorData')}</p>}
      </Section>

      <Section title={t('Analysis.whyTitle')}>
        <ul className="divide-y divide-line">
          {FACTOR_KEYS.map((k) => (
            <FactorBar key={k} result={r} k={k} />
          ))}
        </ul>
      </Section>

      <FactorBreakdown result={r} />

      <Section title={t('Details.swotTitle')}>
        <div className="grid gap-4 md:grid-cols-3">
          <div>
            <h3 className="font-semibold text-teal">{t('Run.existing.strengths')}</h3>
            {lists.strengths.length ? (
              <ul className="list-disc pl-5">
                {lists.strengths.map((k) => (
                  <li key={k}>{t('Run.existing.strong', { factor: factors(k) })}</li>
                ))}
              </ul>
            ) : (
              <p className="text-muted">{t('Run.existing.noneStrong')}</p>
            )}
          </div>
          <div>
            <h3 className="font-semibold text-danger">{t('Run.existing.weak')}</h3>
            {lists.weaknesses.length ? (
              <ul className="list-disc pl-5">
                {lists.weaknesses.map((k) => (
                  <li key={k}>{t('Run.existing.weakPoint', { factor: factors(k) })}</li>
                ))}
              </ul>
            ) : (
              <p className="text-muted">{t('Run.existing.noneWeak')}</p>
            )}
          </div>
          <div>
            <h3 className="font-semibold text-amber">{t('Details.risks')}</h3>
            {r.warnings.length ? (
              <ul className="list-disc pl-5 text-sm">
                {r.warnings.map((w) => (
                  <li key={w.code + (w.factor ?? '')}>{w.message}</li>
                ))}
              </ul>
            ) : (
              <p className="text-muted">{t('Details.noRisks')}</p>
            )}
          </div>
        </div>
      </Section>

      <Section title={t('Details.competitionTitle')}>
        {catchments.isPending && <Spinner label={t('Common.loading')} />}
        {catchments.isError && (
          <ErrorBox message={t('Details.catchmentsFailed')} onRetry={() => void catchments.refetch()} />
        )}
        {near && wide && (
          <div className="grid gap-4 md:grid-cols-2">
            <PairBars
              tone="danger"
              title={t('Details.similarPlaces')}
              rows={[
                { label: '500 m', value: near.competitors, text: fmt(near.competitors) },
                { label: '1 km', value: wide.competitors, text: fmt(wide.competitors) },
              ]}
            />
            <PairBars
              tone="danger"
              title={t('Details.per10k')}
              rows={[
                { label: '500 m', value: near.competitorsPer10k, text: fmt(near.competitorsPer10k) },
                { label: '1 km', value: wide.competitorsPer10k, text: fmt(wide.competitorsPer10k) },
              ]}
            />
          </div>
        )}
        <div className="mt-3">
          <Nearby title={t('Analysis.nearestCompetitors')} items={r.context.competitors} />
        </div>
        <p className="mt-2 text-xs text-ink-soft">{evidenceText(t, r, 'competition', nf)}</p>
      </Section>

      <Section title={t('Details.populationTitle')}>
        {near && wide && (
          <PairBars
            title={t('Details.residents')}
            rows={[
              { label: '500 m', value: near.residents, text: fmt(near.residents) },
              { label: '1 km', value: wide.residents, text: fmt(wide.residents) },
            ]}
          />
        )}
        <p className="mt-2 text-xs text-ink-soft">{evidenceText(t, r, 'population', nf)}</p>
        <p className="mt-1 text-xs text-muted">{t('Details.noDemographics')}</p>
      </Section>

      <Section title={t('Details.amenitiesTitle')}>
        {near && wide && (
          <PairBars
            tone="teal"
            title={t('Details.facilities')}
            rows={[
              { label: '500 m', value: near.facilities, text: fmt(near.facilities) },
              { label: '1 km', value: wide.facilities, text: fmt(wide.facilities) },
            ]}
          />
        )}
        <div className="mt-3">
          <Nearby title={t('Analysis.nearestMagnets')} items={r.context.customerMagnets} />
        </div>
        <p className="mt-2 text-xs text-ink-soft">{evidenceText(t, r, 'target', nf)}</p>
      </Section>

      <Section title={t('Details.roadsTitle')}>
        <p className="text-ink-soft">{evidenceText(t, r, 'accessibility', nf)}</p>
        {near && wide && (
          <p className="mt-1 text-sm text-muted">
            {t('Details.roadsTable', {
              near: fmt(near.roadKm),
              wide: fmt(wide.roadKm),
              busNear: fmt(near.busStops),
              busWide: fmt(wide.busStops),
            })}
          </p>
        )}
        <p className="mt-1 text-xs text-muted">{t('Details.majorRoadsOnly')}</p>
      </Section>

      <Section title={t('Details.catchmentsTitle')}>
        {near && wide && (
          <table className="w-full text-left">
            <thead>
              <tr className="text-xs uppercase text-muted">
                <th className="py-1 pr-3">{t('Details.col.measure')}</th>
                <th className="py-1 pr-3">500 m</th>
                <th className="py-1">1 km</th>
              </tr>
            </thead>
            <tbody>
              {(
                [
                  ['residents', near.residents, wide.residents],
                  ['similar', near.competitors, wide.competitors],
                  ['per10k', near.competitorsPer10k, wide.competitorsPer10k],
                  ['magnets', near.magnets, wide.magnets],
                  ['facilities', near.facilities, wide.facilities],
                  ['bus', near.busStops, wide.busStops],
                  ['roadKm', near.roadKm, wide.roadKm],
                ] as const
              ).map(([key, a, b]) => (
                <tr key={key} className="border-t border-line">
                  <th scope="row" className="py-1.5 pr-3 text-left font-medium">
                    {t(`Details.measures.${key}`)}
                  </th>
                  <td className="py-1.5 pr-3 tabular-nums">{fmt(a)}</td>
                  <td className="py-1.5 tabular-nums">{fmt(b)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Section>

      <SiteArea analysisId={analysisId} result={r} />

      <Section title={t('Analysis.openDataUsed')} aside={<Badge tone="teal">{t('Analysis.openData')}</Badge>}>
        <ul className="space-y-2 text-xs text-ink-soft">
          {r.provenance.map((p) => (
            <li key={p.dataset}>
              <p>
                <span className="font-semibold">{p.dataset}</span>
                {t('Analysis.provenanceRest', { source: p.source, licence: p.licence ?? '', date: p.retrievedAt })}
              </p>
              {p.limitations && <p className="text-muted">{p.limitations}</p>}
            </li>
          ))}
        </ul>
        <Link
          href={`/help?kind=data_error&analysis=${analysisId}&run=${runId}`}
          className="mt-3 inline-block text-xs font-semibold text-brand"
        >
          {t('Help.reportLink')}
        </Link>
      </Section>

      <SavePanel analysisId={analysisId} />

      <CostCheck analysisId={analysisId} budget={results.data?.run.inputs.budget} />

      <AdvisorPanel runId={runId} analysisIds={[analysisId]} names={[title]} />
    </div>
  );
}
