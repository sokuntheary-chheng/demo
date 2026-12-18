'use client';

import { MIN_SITE_SPACING_M, TOP_SITES, type RunResultsView, type RunSite, type RunView } from '@where2open/contracts';
import { useTranslations } from 'next-intl';
import dynamic from 'next/dynamic';
import { useEffect, useMemo, useState } from 'react';
import { Link, useRouter } from '../../i18n/navigation';
import { factorLists } from '../../lib/clientFactors';
import { rankCells, samePlace, sameWeights } from '../../lib/rerank';
import { useAnalysis, useOpenDetails, useRunCells } from '../../lib/queries';
import DataPanel from '../DataPanel';
import { useCompare } from '../shell/CompareTray';
import AdvisorPanel from './AdvisorPanel';
import { Badge, ErrorBox, Spinner } from '../ui';
import type { MapNearby, MapSite } from './ResultsMap';
import WeightSliders from './WeightSliders';

const ResultsMap = dynamic(() => import('./ResultsMap'), {
  ssr: false,
  loading: () => <div className="h-full min-h-72 rounded-xl bg-canvas" />,
});

interface Item {
  key: string;
  rank: number;
  lng: number;
  lat: number;
  score: number | null;
  stored: RunSite | null;
  cellIndex: number | null;
  strengths: string[];
  weaknesses: string[];
}

export default function ResultsExplorer({ run, results }: { run: RunView; results: RunResultsView }) {
  const t = useTranslations('Results');
  const factors = useTranslations('Factors');
  const conf = useTranslations('Run.confidence');
  const router = useRouter();
  const cells = useRunCells(run.id, true);
  const open = useOpenDetails(run.id);
  const compare = useCompare();
  const [weights, setWeights] = useState<Record<string, number> | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [openFailed, setOpenFailed] = useState(false);

  const original = cells.data?.weights;
  const current = weights ?? original ?? null;
  const preview = Boolean(original && current && !sameWeights(current, original));
  const existingScore = results.existing?.score ?? null;

  const items: Item[] = useMemo(() => {
    if (!preview || !cells.data || !current) {
      return results.sites.map((s) => ({
        key: s.analysisId,
        rank: s.rank,
        lng: s.lng,
        lat: s.lat,
        score: s.score,
        stored: s,
        cellIndex: null,
        strengths: s.strengths,
        weaknesses: s.weaknesses,
      }));
    }
    return rankCells(cells.data, current, TOP_SITES, MIN_SITE_SPACING_M).map((c, i) => {
      const stored = results.sites.find((s) => samePlace(s, c)) ?? null;
      const lists = factorLists(c.factors);
      return {
        key: stored?.analysisId ?? `cell-${c.index}`,
        rank: i + 1,
        lng: c.lng,
        lat: c.lat,
        score: Math.round(c.score),
        stored,
        cellIndex: c.index,
        strengths: lists.strengths,
        weaknesses: lists.weaknesses,
      };
    });
  }, [preview, cells.data, current, results.sites]);

  const active = items.find((i) => i.key === selected) ?? items[0] ?? null;
  useEffect(() => {
    if (active && active.key !== selected) setSelected(active.key);
  }, [active, selected]);

  const analysis = useAnalysis(active?.stored?.analysisId);
  const nearby: MapNearby[] = useMemo(
    () => [
      ...(analysis.data?.context.competitors ?? []).map((p) => ({
        lng: p.lng,
        lat: p.lat,
        kind: 'competitor' as const,
        name: p.name,
      })),
      ...(analysis.data?.context.customerMagnets ?? []).map((p) => ({
        lng: p.lng,
        lat: p.lat,
        kind: 'magnet' as const,
        name: p.name,
      })),
    ],
    [analysis.data],
  );
  const mapSites: MapSite[] = items.map((i) => ({
    key: i.key,
    rank: i.rank,
    lng: i.lng,
    lat: i.lat,
    active: i.key === active?.key,
  }));

  async function openDetails(item: Item) {
    setOpenFailed(false);
    if (item.stored) {
      router.push(`/analyses/${run.id}/sites/${item.stored.analysisId}`);
      return;
    }
    if (item.cellIndex === null) return;
    try {
      const { analysisId } = await open.mutateAsync(item.cellIndex);
      router.push(`/analyses/${run.id}/sites/${analysisId}`);
    } catch {
      setOpenFailed(true);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">{results.existing ? t('alternatives') : t('title')}</h2>
        <DataPanel />
      </div>

      {cells.isPending && <Spinner label={t('loadingCells')} />}
      {cells.isError && <ErrorBox message={t('cellsFailed')} onRetry={() => void cells.refetch()} />}
      {cells.data && current && original && (
        <WeightSliders weights={current} original={original} changed={preview} onChange={setWeights} />
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <div>
          {preview && (
            <p className="mb-2 rounded-lg border border-amber/40 bg-amber-soft p-2 text-sm">{t('previewBanner')}</p>
          )}
          {openFailed && <ErrorBox message={t('openFailed')} />}
          <ol aria-label={t('listLabel')} className="grid gap-2">
            {items.map((item) => {
              const isActive = item.key === active?.key;
              const delta = existingScore !== null && item.score !== null ? item.score - existingScore : null;
              return (
                <li
                  key={item.key}
                  className={`rounded-xl border bg-surface p-3 ${isActive ? 'border-brand shadow-sm' : 'border-line'}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => setSelected(item.key)}
                      aria-pressed={isActive}
                      className="min-w-0 flex-1 text-left"
                    >
                      <span className="flex items-center gap-2">
                        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand font-bold text-white">
                          {item.rank}
                        </span>
                        <span className="font-semibold">{item.stored?.khan ?? t('unknownArea')}</span>
                        {item.stored?.confidence ? (
                          <Badge
                            tone={
                              item.stored.confidence === 'high'
                                ? 'teal'
                                : item.stored.confidence === 'medium'
                                  ? 'amber'
                                  : 'danger'
                            }
                          >
                            {conf(item.stored.confidence)}
                          </Badge>
                        ) : (
                          <Badge tone="neutral">{t('noConfidence')}</Badge>
                        )}
                      </span>
                      <span className="mt-1 block text-xs text-muted">
                        {item.lat.toFixed(4)}, {item.lng.toFixed(4)}
                      </span>
                    </button>
                    <div className="text-right">
                      <p className="text-2xl font-extrabold leading-none">{item.score ?? '–'}</p>
                      {delta !== null && (
                        <p className={`text-xs ${delta > 0 ? 'font-semibold text-teal' : 'text-muted'}`}>
                          {t('vsYours', { delta: `${delta > 0 ? '+' : ''}${delta}` })}
                        </p>
                      )}
                    </div>
                  </div>
                  <p className="mt-2 text-sm text-ink-soft">
                    {item.strengths.length > 0 && (
                      <span>{t('strongAt', { list: item.strengths.map((k) => factors(k)).join(', ') })} </span>
                    )}
                    {item.weaknesses.length > 0 && (
                      <span className="text-danger">
                        {t('weakAt', { list: item.weaknesses.map((k) => factors(k)).join(', ') })}
                      </span>
                    )}
                    {item.strengths.length === 0 && item.weaknesses.length === 0 && (
                      <span className="text-muted">{t('balanced')}</span>
                    )}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-4">
                    {item.stored ? (
                      <Link
                        href={`/analyses/${run.id}/sites/${item.stored.analysisId}`}
                        className="font-semibold text-brand"
                      >
                        {t('details')}
                      </Link>
                    ) : (
                      <button
                        type="button"
                        disabled={open.isPending}
                        onClick={() => void openDetails(item)}
                        className="font-semibold text-brand disabled:opacity-60"
                      >
                        {open.isPending ? t('opening') : t('loadDetails')}
                      </button>
                    )}
                    {item.stored && (
                      <label className="inline-flex cursor-pointer items-center gap-1.5 text-sm">
                        <input
                          type="checkbox"
                          checked={compare.has(item.stored.analysisId)}
                          disabled={!compare.has(item.stored.analysisId) && compare.full}
                          onChange={() => compare.toggle(item.stored!.analysisId)}
                          className="h-4 w-4 accent-teal"
                        />
                        {t('addToCompare', { rank: item.rank })}
                      </label>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
          {items.length === 0 && <p className="text-muted">{t('noSites')}</p>}
        </div>

        <div className="lg:sticky lg:top-4 lg:h-[520px]">
          <ResultsMap
            sites={mapSites}
            existing={results.existing ? { lng: results.existing.lng, lat: results.existing.lat } : null}
            circleAt={active ? { lng: active.lng, lat: active.lat } : null}
            nearby={nearby}
            onPick={setSelected}
            label={t('mapLabel')}
            fitKey={items.map((i) => i.key).join('|')}
          />
          <ul className="mt-2 flex flex-wrap gap-3 text-xs text-muted" aria-label={t('legend')}>
            <li>
              <span className="mr-1 inline-block h-0.5 w-5 bg-teal align-middle" />
              {t('circle500')}
            </li>
            <li>
              <span className="mr-1 inline-block h-0.5 w-5 border-t-2 border-dashed border-brand align-middle" />
              {t('circle1k')}
            </li>
            <li>
              <span className="mr-1 inline-block h-2.5 w-2.5 rounded-full bg-danger align-middle" />
              {t('competitors')}
            </li>
            <li>
              <span className="mr-1 inline-block h-2.5 w-2.5 rounded-full bg-teal align-middle" />
              {t('magnets')}
            </li>
          </ul>
        </div>
      </div>
      {active?.stored && (
        <AdvisorPanel
          runId={run.id}
          analysisIds={[active.stored.analysisId]}
          names={[active.stored.khan ? `#${active.rank} ${active.stored.khan}` : `#${active.rank}`]}
        />
      )}
    </div>
  );
}
