'use client';

import type { SiteAreaView } from '@where2open/contracts';
import type { MapNearby, MapSite } from '../runs/ResultsMap';
import { useTranslations } from 'next-intl';
import dynamic from 'next/dynamic';
import { useMemo, useState } from 'react';
import { Link, useRouter } from '../../i18n/navigation';
import { useCompareDetails, useDeleteComparison, useSaveComparison, useUpdateComparison } from '../../lib/queries';
import { FACTOR_KEYS, type ComparisonResult, type FactorKey } from '../../lib/types';
import { rawFigure } from '../../lib/figures';
import { useDisplay } from '../../lib/use-display';
import ConfirmDialog from '../ConfirmDialog';
import GroupedBars from '../charts/GroupedBars';
import { useCompare } from '../shell/CompareTray';
import { Badge, Section, Spinner } from '../ui';

const ResultsMap = dynamic(() => import('../runs/ResultsMap'), {
  ssr: false,
  loading: () => <div className="h-full min-h-72 rounded-xl bg-canvas" />,
});

const tagOf = (label: string) => label.slice(-1);

interface Props {
  comparison: ComparisonResult;
  /** `new` is a comparison that is not saved yet. `saved` can be renamed, given a preferred site and deleted. */
  mode: 'new' | 'saved';
  runIdFor?: (analysisId: string) => string | undefined;
}

export default function ComparisonView({ comparison, mode }: Props) {
  const t = useTranslations('Compare');
  const factors = useTranslations('Factors');
  const results = useTranslations('Results');
  const conf = useTranslations('Run.confidence');
  const display = useDisplay();
  const n = (v: number | null | undefined) => (v === null || v === undefined ? t('noData') : display.number(v));
  const router = useRouter();
  const { remove } = useCompare();
  const items = comparison.items;
  const ids = items.map((i) => i.analysisId);
  const { analyses, catchments, insights } = useCompareDetails(ids);
  const save = useSaveComparison();
  const update = useUpdateComparison(comparison.id);
  const deleteComparison = useDeleteComparison();

  const [selected, setSelected] = useState(items[0]?.analysisId ?? '');
  const [preferred, setPreferred] = useState<string | null>(comparison.preferredAnalysisId ?? null);
  const [name, setName] = useState(comparison.name ?? '');
  const [status, setStatus] = useState<'saved' | 'failed' | null>(null);

  const nameOf = (i: number) => analyses[i]?.data?.label ?? t('siteTag', { tag: tagOf(items[i].label) });
  const wide = (i: number) => catchments[i]?.data?.find((c) => c.radiusM === 1000);
  const measured = (i: number, k: FactorKey) => {
    const raw = analyses[i]?.data?.factors[k].raw;
    const value = raw === undefined ? null : rawFigure(k, raw);
    if (value === null) return null;
    const text = display.number(Math.round(value));
    return (
      <span className="block text-xs font-normal text-muted">
        {k === 'accessibility' ? results('areas.metres', { value: text }) : text} {results(`figureWord.${k}`)}
      </span>
    );
  };
  const loadingDetails = analyses.some((a) => a.isPending) || catchments.some((c) => c.isPending);

  const mapSites: MapSite[] = items.flatMap((it, i) =>
    it.location
      ? [
          {
            key: it.analysisId,
            rank: i + 1,
            text: tagOf(it.label),
            lng: it.location.lng,
            lat: it.location.lat,
            active: it.analysisId === selected,
          },
        ]
      : [],
  );
  const selectedIndex = Math.max(0, ids.indexOf(selected));
  const selectedAnalysis = analyses[selectedIndex]?.data;
  const nearby: MapNearby[] = useMemo(
    () => [
      ...(selectedAnalysis?.context.competitors ?? []).map((p) => ({
        lng: p.lng,
        lat: p.lat,
        kind: 'competitor' as const,
        name: p.name,
      })),
      ...(selectedAnalysis?.context.customerMagnets ?? []).map((p) => ({
        lng: p.lng,
        lat: p.lat,
        kind: 'magnet' as const,
        name: p.name,
      })),
    ],
    [selectedAnalysis],
  );
  const circleAt = items[selectedIndex]?.location ?? null;

  const chart = [
    { label: t('total'), values: items.map((it) => ({ tag: tagOf(it.label), value: it.total })) },
    ...FACTOR_KEYS.map((k) => ({
      label: factors(k),
      values: items.map((it) => ({ tag: tagOf(it.label), value: it.factors[k].score })),
    })),
  ];

  async function onPreferred(id: string) {
    setPreferred(id);
    setStatus(null);
    if (mode === 'saved') {
      try {
        await update.mutateAsync({ preferredAnalysisId: id });
        setStatus('saved');
      } catch {
        setStatus('failed');
      }
    }
  }

  async function saveNew() {
    setStatus(null);
    try {
      const created = await save.mutateAsync({
        analysisIds: ids,
        ...(name.trim() ? { name: name.trim() } : {}),
        ...(preferred ? { preferredAnalysisId: preferred } : {}),
      });
      router.push(`/compare/${created.id}`);
    } catch {
      setStatus('failed');
    }
  }

  async function rename() {
    setStatus(null);
    try {
      await update.mutateAsync({ name: name.trim() || undefined });
      setStatus('saved');
    } catch {
      setStatus('failed');
    }
  }

  const leaderTag = items.find((i) => i.analysisId === comparison.leaderAnalysisId)?.label;

  return (
    <div className="space-y-4">
      <Section title={t('sites')}>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
          {items.map((it, i) => {
            const isSelected = it.analysisId === selected;
            return (
              <li
                key={it.analysisId}
                className={`rounded-xl border p-3 ${isSelected ? 'border-brand' : 'border-line'}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setSelected(it.analysisId)}
                    aria-pressed={isSelected}
                    className="min-w-0 text-left"
                  >
                    <span className="flex items-center gap-2">
                      <span className="grid h-7 w-7 place-items-center rounded-full bg-brand font-bold text-white">
                        {tagOf(it.label)}
                      </span>
                      <span className="truncate font-semibold">{nameOf(i)}</span>
                    </span>
                    <span className="mt-1 block text-xs text-muted">{it.khan?.name ?? t('unknownArea')}</span>
                  </button>
                  <p className="text-3xl font-extrabold leading-none">{it.total ?? '–'}</p>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <Badge tone={it.confidence === 'high' ? 'teal' : it.confidence === 'medium' ? 'amber' : 'danger'}>
                    {conf(it.confidence)}
                  </Badge>
                  {it.analysisId === comparison.leaderAnalysisId && <Badge tone="teal">{t('leader')}</Badge>}
                  {it.gapToLeader !== null && it.gapToLeader > 0 && (
                    <span className="text-xs text-muted">{t('behind', { gap: it.gapToLeader })}</span>
                  )}
                </div>
                {mode === 'new' && (
                  <button
                    type="button"
                    onClick={() => remove(it.analysisId)}
                    className="mt-2 text-xs font-medium text-muted underline hover:text-danger"
                  >
                    {t('dropSite')}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
        {leaderTag && comparison.gapToSecond !== null && (
          <p className="mt-3 text-muted">{t('leadSummary', { tag: tagOf(leaderTag), gap: comparison.gapToSecond })}</p>
        )}
      </Section>

      <Section title={t('tableTitle')}>
        {loadingDetails && <Spinner label={t('loadingDetails')} />}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[32rem] text-left">
            <thead>
              <tr className="text-xs uppercase text-muted">
                <th className="py-1 pr-3">{t('measure')}</th>
                {items.map((it) => (
                  <th key={it.analysisId} className="py-1 pr-3">
                    {t('siteTag', { tag: tagOf(it.label) })}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr className="border-t border-line">
                <th scope="row" className="py-1.5 pr-3 text-left font-medium">
                  {t('total')}
                </th>
                {items.map((it) => (
                  <td key={it.analysisId} className="py-1.5 pr-3 font-bold tabular-nums">
                    {it.total ?? '–'}
                  </td>
                ))}
              </tr>
              {FACTOR_KEYS.map((k) => (
                <tr key={k} className="border-t border-line">
                  <th scope="row" className="py-1.5 pr-3 text-left font-medium">
                    {factors(k)}
                  </th>
                  {items.map((it) => {
                    const best = comparison.factorSpread?.[k]?.bestAnalysisId === it.analysisId;
                    return (
                      <td
                        key={it.analysisId}
                        className={`py-1.5 pr-3 tabular-nums ${best ? 'font-semibold text-teal' : ''}`}
                      >
                        {it.factors[k].score ?? t('noData')}
                        {best && <span className="ml-1 text-xs">{t('best')}</span>}
                        {measured(items.indexOf(it), k)}
                      </td>
                    );
                  })}
                </tr>
              ))}
              <tr className="border-t border-line">
                <th scope="row" className="py-1.5 pr-3 text-left font-medium">
                  {t('residents')}
                </th>
                {items.map((it, i) => (
                  <td key={it.analysisId} className="py-1.5 pr-3 tabular-nums">
                    {n(wide(i)?.residents)}
                  </td>
                ))}
              </tr>
              <tr className="border-t border-line">
                <th scope="row" className="py-1.5 pr-3 text-left font-medium">
                  {t('per10k')}
                </th>
                {items.map((it, i) => (
                  <td key={it.analysisId} className="py-1.5 pr-3 tabular-nums">
                    {n(wide(i)?.competitorsPer10k)}
                  </td>
                ))}
              </tr>
              <tr className="border-t border-line">
                <th scope="row" className="py-1.5 pr-3 text-left font-medium">
                  {t('facilities')}
                </th>
                {items.map((it, i) => (
                  <td key={it.analysisId} className="py-1.5 pr-3 tabular-nums">
                    {n(wide(i)?.facilities)}
                  </td>
                ))}
              </tr>
              <tr className="border-t border-line">
                <th scope="row" className="py-1.5 pr-3 text-left font-medium">
                  {t('missing')}
                </th>
                {items.map((it) => (
                  <td key={it.analysisId} className="py-1.5 pr-3 text-xs">
                    {it.missingFactors.length ? it.missingFactors.map((k) => factors(k)).join(', ') : t('none')}
                  </td>
                ))}
              </tr>
              <tr className="border-t border-line">
                <th scope="row" className="py-1.5 pr-3 text-left font-medium">
                  {t('risks')}
                </th>
                {items.map((it, i) => (
                  <td key={it.analysisId} className="py-1.5 pr-3 text-xs">
                    {analyses[i]?.data?.warnings.length
                      ? t('warningCount', { count: analyses[i].data!.warnings.length })
                      : t('none')}
                  </td>
                ))}
              </tr>
              <tr className="border-t-2 border-line">
                <th scope="col" colSpan={items.length + 1} className="pb-1 pt-3 text-left text-xs font-bold uppercase tracking-wide text-ink-soft">
                  {t('areaHeading')}
                </th>
              </tr>
              {(
                [
                  ['areaName', (a: SiteAreaView) => a.name],
                  ['areaResidents', (a: SiteAreaView) => n(a.population)],
                  ['areaPer10k', (a: SiteAreaView) => n(a.placesPer10k)],
                  ['areaRoadKm', (a: SiteAreaView) => n(a.roadKm)],
                  ['areaCoverage', (a: SiteAreaView) => a.dataCoverage],
                ] as const
              ).map(([key, value]) => (
                <tr key={key} className="border-t border-line">
                  <th scope="row" className="py-1.5 pr-3 text-left font-medium">
                    {t(key)}
                  </th>
                  {items.map((it, i) => {
                    const area = insights[i]?.data?.area;
                    return (
                      <td key={it.analysisId} className="py-1.5 pr-3 tabular-nums">
                        {insights[i]?.isPending ? '…' : area ? value(area) : t('noData')}
                      </td>
                    );
                  })}
                </tr>
              ))}
              <tr className="border-t border-line">
                <th scope="row" className="py-1.5 pr-3 text-left font-medium">
                  {t('areaRoad')}
                </th>
                {items.map((it, i) => {
                  const road = insights[i]?.data?.road;
                  return (
                    <td key={it.analysisId} className="py-1.5 pr-3 text-xs">
                      {insights[i]?.isPending ? '…' : road?.distanceM === null || !road ? t('noData') : t('areaRoadValue', { distance: road.distanceM, kind: road.roadClass ?? '' })}
                    </td>
                  );
                })}
              </tr>
            </tbody>
          </table>
          <p className="mt-2 text-xs text-muted">{t('areaNote')}</p>
        </div>
      </Section>

      <div className="grid gap-4 lg:grid-cols-2">
        <Section title={t('chartTitle')}>
          <GroupedBars title={t('chartLabel')} groups={chart} noData={t('noData')} />
        </Section>
        <Section title={t('mapTitle')}>
          <div className="h-80">
            <ResultsMap
              sites={mapSites}
              existing={null}
              circleAt={circleAt}
              nearby={nearby}
              onPick={setSelected}
              label={t('mapLabel')}
              fitKey={ids.join('|')}
            />
          </div>
          <p className="mt-2 text-xs text-muted">{t('mapNote')}</p>
        </Section>
      </div>

      {comparison.notes && comparison.notes.length > 0 && (
        <Section title={t('notesTitle')}>
          <ul className="list-disc space-y-1 pl-5 text-ink-soft">
            {comparison.notes.map((n) => (
              <li key={n.code}>{n.message}</li>
            ))}
          </ul>
        </Section>
      )}

      <Section title={t('decideTitle')}>
        <fieldset className="grid gap-2">
          <legend className="font-medium text-ink-soft">{t('preferred')}</legend>
          {items.map((it, i) => (
            <label
              key={it.analysisId}
              className="flex cursor-pointer items-center gap-2 rounded-lg border border-line px-3 py-2 hover:bg-brand-soft"
            >
              <input
                type="radio"
                name="preferred"
                checked={preferred === it.analysisId}
                onChange={() => void onPreferred(it.analysisId)}
                className="accent-brand"
              />
              <span className="font-semibold">{t('siteTag', { tag: tagOf(it.label) })}</span>
              <span className="text-muted">{nameOf(i)}</span>
            </label>
          ))}
        </fieldset>
        <div className="mt-3 grid max-w-md gap-1">
          <label htmlFor="cmp-name" className="font-medium text-ink-soft">
            {t('name')}
          </label>
          <input
            id="cmp-name"
            value={name}
            maxLength={200}
            onChange={(e) => setName(e.target.value)}
            placeholder={t('namePlaceholder')}
            className="rounded-lg border border-line bg-surface px-3 py-2"
          />
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          {mode === 'new' ? (
            <button
              type="button"
              disabled={save.isPending}
              onClick={() => void saveNew()}
              className="rounded-lg bg-brand px-4 py-2 font-semibold text-white hover:bg-brand-dark disabled:opacity-60"
            >
              {t('save')}
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={update.isPending}
                onClick={() => void rename()}
                className="rounded-lg border border-line bg-surface px-4 py-2 font-semibold hover:bg-brand-soft disabled:opacity-60"
              >
                {t('rename')}
              </button>
              <ConfirmDialog
                trigger={t('delete.trigger')}
                title={t('delete.title')}
                body={t('delete.body')}
                confirmLabel={t('delete.confirm')}
                cancelLabel={t('delete.keep')}
                busy={deleteComparison.isPending}
                onConfirm={async () => {
                  await deleteComparison.mutateAsync(comparison.id).catch(() => undefined);
                  router.push('/favorites');
                }}
              />
            </>
          )}
          <span role="status" className={status === 'failed' ? 'text-danger' : 'text-teal'}>
            {status === 'saved' ? t('saved') : status === 'failed' ? t('failed') : ''}
          </span>
        </div>
        <p className="mt-2 text-xs text-muted">{t('decideNote')}</p>
        {mode === 'saved' && (
          <p className="mt-2">
            <Link href="/favorites" className="font-semibold text-brand">
              {t('toFavorites')}
            </Link>
          </p>
        )}
      </Section>
    </div>
  );
}
