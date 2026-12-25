'use client';

import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import dynamic from 'next/dynamic';
import { useCallback, useMemo, useState } from 'react';
import { Link } from '../../i18n/navigation';
import { api } from '../../lib/api';
import {
  classBreaks,
  classOf,
  combinedRank,
  filterRows,
  MEASURES,
  measureValue,
  sortRows,
  toRows,
  WISHES,
  type AreaRow,
  type Measure,
  type SortKey,
  type SortOrder,
  type Wish,
} from '../../lib/areas';
import type { Translate } from '../../lib/format';
import { POPGRID_MIN_ZOOM } from '../../lib/geo';
import { useBusinessTypes, useKhanSummaries, useSangkats } from '../../lib/queries';
import { useDisplay } from '../../lib/use-display';
import { Badge, ErrorBox, Section, Spinner } from '../ui';
import AreaCard from './AreaCard';
import { AREA_COLORS, NO_VALUE_COLOR, type AreaFeatureProps } from './AreaMap';

const AreaMap = dynamic(() => import('./AreaMap'), { ssr: false, loading: () => <div className="h-[420px] rounded-xl border border-line md:h-[560px]" /> });

const COVERAGE = ['High', 'Medium', 'Low'] as const;
type Level = 'sangkat' | 'khan';

function toggle<T>(set: ReadonlySet<T>, value: T): Set<T> {
  const next = new Set(set);
  if (next.has(value)) next.delete(value);
  else next.add(value);
  return next;
}

export default function AreaExplorer() {
  const t = useTranslations() as Translate;
  const display = useDisplay();
  const types = useBusinessTypes();
  const [level, setLevel] = useState<Level>('sangkat');
  const [measure, setMeasure] = useState<Measure>('population');
  const [typeId, setTypeId] = useState('');
  const [wishes, setWishes] = useState<ReadonlySet<Wish>>(new Set());
  const [coverage, setCoverage] = useState<ReadonlySet<string>>(new Set());
  const [khans, setKhans] = useState<ReadonlySet<string>>(new Set());
  const [sort, setSort] = useState<{ key: SortKey | 'match'; order: SortOrder }>({ key: 'population', order: 'desc' });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showPopulation, setShowPopulation] = useState(false);
  const [zoom, setZoom] = useState(11);

  const type = typeId || undefined;
  const sangkats = useSangkats(type);
  const khanList = useKhanSummaries(type);
  const layer = useQuery({ queryKey: ['layer', 'sangkats'], queryFn: () => api.layer('sangkats', {}), staleTime: 60 * 60_000 });

  const active = level === 'sangkat' ? sangkats : khanList;
  const rows = useMemo(() => toRows(level === 'sangkat' ? (sangkats.data?.items ?? []) : (khanList.data?.items ?? [])), [level, sangkats.data, khanList.data]);
  const khanOptions = useMemo(() => toRows(khanList.data?.items ?? []).map((r) => ({ code: r.id, name: r.name })).sort((a, b) => a.name.localeCompare(b.name)), [khanList.data]);

  const effectiveMeasure: Measure = measure === 'gap' && !type ? 'population' : measure;
  const tickedMeasures = useMemo(
    () => WISHES.filter((w) => wishes.has(w.key) && (w.measure !== 'gap' || type)).map((w) => w.measure as Measure),
    [wishes, type],
  );
  const filtered = useMemo(() => filterRows(rows, { khans, coverage }), [rows, khans, coverage]);
  const filteredIds = useMemo(() => new Set(filtered.map((r) => r.id)), [filtered]);
  const rank = useMemo(() => combinedRank(filtered, tickedMeasures), [filtered, tickedMeasures]);
  const hasMatch = tickedMeasures.length > 0;
  const sortKey: SortKey | 'match' = sort.key === 'match' && !hasMatch ? 'population' : sort.key === 'gap' && !type ? 'population' : sort.key;

  const view = useMemo(() => {
    if (sortKey !== 'match') return sortRows(filtered, sortKey, sort.order);
    const sign = sort.order === 'asc' ? 1 : -1;
    return [...filtered].sort((a, b) => {
      const x = rank.get(a.id)?.score ?? null;
      const y = rank.get(b.id)?.score ?? null;
      if (x === null && y === null) return 0;
      if (x === null) return 1;
      if (y === null) return -1;
      return sign * (x - y);
    });
  }, [filtered, sortKey, sort.order, rank]);

  const breaks = useMemo(() => classBreaks(rows.map((r) => measureValue(r, effectiveMeasure)), AREA_COLORS.length), [rows, effectiveMeasure]);
  const rowById = useMemo(() => new Map(rows.map((r) => [r.id, r])), [rows]);
  const rowFor = useCallback((p: AreaFeatureProps) => rowById.get(level === 'sangkat' ? p.pcode : p.khanCode), [rowById, level]);

  const colorOf = useCallback(
    (p: AreaFeatureProps) => {
      const row = rowFor(p);
      const c = row ? classOf(measureValue(row, effectiveMeasure), breaks) : null;
      return c === null ? NO_VALUE_COLOR : AREA_COLORS[Math.min(c, AREA_COLORS.length - 1)];
    },
    [rowFor, effectiveMeasure, breaks],
  );
  const dimmed = useCallback((p: AreaFeatureProps) => {
    const row = rowFor(p);
    return !row || !filteredIds.has(row.id);
  }, [rowFor, filteredIds]);
  const selected = useCallback((p: AreaFeatureProps) => selectedId !== null && rowFor(p)?.id === selectedId, [rowFor, selectedId]);
  const fmt = useCallback((v: number | null) => (v === null ? t('Common.noData') : display.number(Math.round(v * 10) / 10)), [display, t]);
  const labelOf = useCallback(
    (p: AreaFeatureProps) => {
      const row = rowFor(p);
      return row ? `${row.name}: ${fmt(measureValue(row, effectiveMeasure))}` : p.name;
    },
    [rowFor, effectiveMeasure, fmt],
  );

  const legend = useMemo(() => {
    const values = rows.map((r) => measureValue(r, effectiveMeasure)).filter((v): v is number => v !== null).sort((a, b) => a - b);
    const edges = [values[0], ...breaks, values[values.length - 1]];
    return AREA_COLORS.map((color, i) => ({ color, from: edges[i], to: edges[i + 1] })).filter((s) => s.from !== undefined && s.to !== undefined);
  }, [rows, breaks, effectiveMeasure]);

  const selectedKhan = level === 'khan' ? khanList.data?.items.find((k) => k.khanCode === selectedId) : undefined;
  const typeName = types.data?.find((x) => x.id === typeId)?.name;
  const measureName = t(`Areas.measure.${effectiveMeasure}`);

  function changeSort(key: SortKey | 'match') {
    setSort((s) => (s.key === key ? { key, order: s.order === 'asc' ? 'desc' : 'asc' } : { key, order: key === 'name' ? 'asc' : 'desc' }));
  }

  function toggleWish(w: Wish) {
    const next = toggle(wishes, w);
    setWishes(next);
    if (next.size > 0 && !hasMatch) setSort({ key: 'match', order: 'desc' });
    if (next.size === 0 && sort.key === 'match') setSort({ key: 'population', order: 'desc' });
  }

  const columns: Array<{ key: SortKey; label: string; value: (r: AreaRow) => string; hidden?: boolean }> = [
    { key: 'population', label: t('Areas.measure.population'), value: (r) => fmt(r.population) },
    { key: 'density', label: t('Areas.measure.density'), value: (r) => fmt(r.densityPerKm2) },
    { key: 'places', label: t('Areas.measure.places'), value: (r) => fmt(r.places) },
    { key: 'placesPer10k', label: t('Areas.measure.placesPer10k'), value: (r) => fmt(r.placesPer10k) },
    { key: 'roadKm', label: t('Areas.measure.roadKm'), value: (r) => fmt(r.roadKm) },
    { key: 'gap', label: t('Areas.measure.gap'), value: (r) => fmt(r.gap), hidden: !type },
  ];
  const aria = (key: SortKey | 'match') => (sortKey === key ? (sort.order === 'asc' ? 'ascending' : 'descending') : 'none');

  return (
    <div className="mx-auto max-w-7xl space-y-4 p-6">
      <div>
        <h1 className="text-2xl font-bold">{t('Areas.title')}</h1>
        <p className="text-muted">{t('Areas.intro')}</p>
      </div>

      <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
        <div className="space-y-4">
          <Section title={t('Areas.controls')}>
            <div className="space-y-3 text-sm">
              <fieldset>
                <legend className="font-medium text-ink-soft">{t('Areas.level.label')}</legend>
                <div className="mt-1 flex gap-4">
                  {(['sangkat', 'khan'] as const).map((l) => (
                    <label key={l} className="inline-flex items-center gap-1.5">
                      <input type="radio" name="level" checked={level === l} onChange={() => { setLevel(l); setSelectedId(null); }} className="accent-brand" />
                      {t(`Areas.level.${l}`)}
                    </label>
                  ))}
                </div>
              </fieldset>

              <label className="grid gap-1">
                <span className="font-medium text-ink-soft">{t('Areas.businessType')}</span>
                <select value={typeId} onChange={(e) => setTypeId(e.target.value)} className="rounded-lg border border-line bg-surface px-3 py-2">
                  <option value="">{t('Areas.businessTypeNone')}</option>
                  {(types.data ?? []).map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name}
                      {x.isTuned ? '' : ` (${t('Areas.preview')})`}
                    </option>
                  ))}
                </select>
                <span className="text-xs text-muted">{t('Areas.businessTypeHint')}</span>
              </label>

              <label className="grid gap-1">
                <span className="font-medium text-ink-soft">{t('Areas.colourBy')}</span>
                <select value={effectiveMeasure} onChange={(e) => setMeasure(e.target.value as Measure)} className="rounded-lg border border-line bg-surface px-3 py-2">
                  {MEASURES.filter((m) => m !== 'gap' || type).map((m) => (
                    <option key={m} value={m}>
                      {t(`Areas.measure.${m}`)}
                    </option>
                  ))}
                </select>
              </label>

              <label className="inline-flex items-center gap-1.5">
                <input type="checkbox" checked={showPopulation} onChange={(e) => setShowPopulation(e.target.checked)} className="h-4 w-4 accent-brand" />
                {t('Areas.popGrid')}
              </label>
              {showPopulation && zoom < POPGRID_MIN_ZOOM && <p className="text-xs text-amber">{t('Areas.popGridZoom', { zoom: POPGRID_MIN_ZOOM })}</p>}
            </div>
          </Section>

          <Section title={t('Areas.wishes.title')}>
            <fieldset>
              <legend className="sr-only">{t('Areas.wishes.title')}</legend>
              <ul className="space-y-1.5 text-sm">
                {WISHES.map((w) => {
                  const blocked = w.measure === 'gap' && !type;
                  return (
                    <li key={w.key}>
                      <label className={`inline-flex items-start gap-1.5 ${blocked ? 'opacity-60' : ''}`}>
                        <input type="checkbox" disabled={blocked} checked={wishes.has(w.key) && !blocked} onChange={() => toggleWish(w.key)} className="mt-1 h-4 w-4 accent-brand" />
                        <span>
                          {t(`Areas.wishes.${w.key}`)}
                          {blocked && <span className="block text-xs text-muted">{t('Areas.wishes.needsType')}</span>}
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            </fieldset>
            <p className="mt-2 text-xs text-muted">{t('Areas.wishes.help')}</p>
            {wishes.size > 0 && (
              <Link
                href={`/analyses/new?${new URLSearchParams({ ...(typeId ? { type: typeId } : {}), wishes: [...wishes].join(',') }).toString()}`}
                className="mt-2 inline-block rounded-lg border border-brand px-3 py-1.5 text-sm font-semibold text-brand hover:bg-brand-soft"
              >
                {t('Areas.wishes.startAnalysis')}
              </Link>
            )}
            {wishes.size > 0 && <p className="mt-1 text-xs text-muted">{t('Areas.wishes.startNote')}</p>}
          </Section>

          <Section
            title={t('Areas.filters.title')}
            aside={
              (coverage.size > 0 || khans.size > 0) && (
                <button type="button" onClick={() => { setCoverage(new Set()); setKhans(new Set()); }} className="text-xs font-semibold text-brand">
                  {t('Areas.filters.clear')}
                </button>
              )
            }
          >
            <fieldset className="mb-3">
              <legend className="text-xs font-semibold text-ink-soft">{t('Areas.filters.coverage')}</legend>
              <div className="mt-1 flex flex-wrap gap-3 text-sm">
                {COVERAGE.map((c) => (
                  <label key={c} className="inline-flex items-center gap-1.5">
                    <input type="checkbox" checked={coverage.has(c)} onChange={() => setCoverage(toggle(coverage, c))} className="h-4 w-4 accent-brand" />
                    {t(`SiteArea.level.${c}`)}
                  </label>
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend className="text-xs font-semibold text-ink-soft">{t('Areas.filters.khans')}</legend>
              <div className="mt-1 grid grid-cols-1 gap-1 text-sm sm:grid-cols-2">
                {khanOptions.map((k) => (
                  <label key={k.code} className="inline-flex items-center gap-1.5">
                    <input type="checkbox" checked={khans.has(k.code)} onChange={() => setKhans(toggle(khans, k.code))} className="h-4 w-4 accent-brand" />
                    {k.name}
                  </label>
                ))}
              </div>
            </fieldset>
          </Section>
        </div>

        <div className="space-y-4">
          <AreaMap
            collection={layer.data}
            colorOf={colorOf}
            dimmed={dimmed}
            selected={selected}
            labelOf={labelOf}
            onSelect={(p) => setSelectedId(rowFor(p)?.id ?? null)}
            showPopulation={showPopulation}
            onZoom={setZoom}
            label={t('Areas.map.label')}
          />
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-soft">
            <span className="font-semibold">{t('Areas.legend', { measure: measureName })}</span>
            {legend.map((s) => (
              <span key={s.color} className="inline-flex items-center gap-1">
                <span aria-hidden className="inline-block h-3 w-5 rounded-sm border border-line" style={{ background: s.color }} />
                {fmt(s.from)} – {fmt(s.to)}
              </span>
            ))}
            <span className="inline-flex items-center gap-1">
              <span aria-hidden className="inline-block h-3 w-5 rounded-sm border border-line" style={{ background: NO_VALUE_COLOR }} />
              {t('Areas.noValue')}
            </span>
          </div>
          <p className="text-xs text-muted">{t('Areas.map.note')}</p>
          {typeName && <p className="text-xs text-muted">{t('Areas.typeNote', { type: typeName })}</p>}
        </div>
      </div>

      {selectedId && <AreaCard level={level} selectedId={selectedId} businessType={type} khan={selectedKhan} onClose={() => setSelectedId(null)} onShowSangkats={(code) => { setLevel('sangkat'); setKhans(new Set([code])); setSelectedId(null); }} />}

      <Section title={t('Areas.table.title')} aside={<Badge tone="neutral">{t('Areas.table.count', { shown: view.length, total: rows.length })}</Badge>}>
        {active.isPending && <Spinner label={t('Common.loading')} />}
        {active.isError && <ErrorBox message={t('Areas.failed')} onRetry={() => void active.refetch()} />}
        {active.data && (
          <div role="region" aria-label={t('Areas.table.title')} tabIndex={0} className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <caption className="sr-only">{t('Areas.table.caption')}</caption>
              <thead>
                <tr className="text-xs uppercase text-muted">
                  <th scope="col" aria-sort={aria('name')} className="py-1 pr-3">
                    <button type="button" onClick={() => changeSort('name')} className="font-semibold uppercase">{t('Areas.table.name')}</button>
                  </th>
                  {level === 'sangkat' && <th scope="col" className="py-1 pr-3">{t('Areas.table.khan')}</th>}
                  {hasMatch && (
                    <th scope="col" aria-sort={aria('match')} className="py-1 pr-3 text-right">
                      <button type="button" onClick={() => changeSort('match')} className="font-semibold uppercase">{t('Areas.table.match')}</button>
                    </th>
                  )}
                  {columns.filter((c) => !c.hidden).map((c) => (
                    <th key={c.key} scope="col" aria-sort={aria(c.key)} className="py-1 pr-3 text-right">
                      <button type="button" onClick={() => changeSort(c.key)} className="font-semibold uppercase">{c.label}</button>
                    </th>
                  ))}
                  <th scope="col" className="py-1">{t('Areas.table.coverage')}</th>
                </tr>
              </thead>
              <tbody>
                {view.map((r) => {
                  const rk = rank.get(r.id);
                  return (
                    <tr key={r.id} className={`border-t border-line ${selectedId === r.id ? 'bg-canvas' : ''}`}>
                      <th scope="row" className="py-1.5 pr-3 font-medium">
                        <button type="button" aria-pressed={selectedId === r.id} onClick={() => setSelectedId(r.id)} className="text-left font-semibold text-brand hover:underline">
                          {r.name}
                        </button>
                      </th>
                      {level === 'sangkat' && <td className="py-1.5 pr-3 text-muted">{r.khanName}</td>}
                      {hasMatch && (
                        <td className="py-1.5 pr-3 text-right tabular-nums">
                          {rk?.score === null || rk === undefined ? '–' : `${Math.round(rk.score * 100)}`}
                          {rk && rk.score !== null && rk.used.length < tickedMeasures.length && (
                            <span className="ml-1 text-xs text-muted" title={t('Areas.table.partial', { used: rk.used.length, total: tickedMeasures.length })}>*</span>
                          )}
                        </td>
                      )}
                      {columns.filter((c) => !c.hidden).map((c) => (
                        <td key={c.key} className="py-1.5 pr-3 text-right tabular-nums">{c.value(r)}</td>
                      ))}
                      <td className="py-1.5">{t(`SiteArea.level.${r.coverage}`)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {view.length === 0 && <p className="py-3 text-muted">{t('Areas.table.empty')}</p>}
          </div>
        )}
        {hasMatch && <p className="mt-2 text-xs text-muted">{t('Areas.table.matchNote')}</p>}
      </Section>

      {active.data && (
        <Section title={t('Areas.sources')}>
          <ul className="space-y-1 text-xs text-muted">
            {active.data.meta.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
            <li>{active.data.meta.attribution}</li>
            {active.data.meta.provenance.map((p) => (
              <li key={p.dataset}>
                <span className="font-semibold">{p.dataset}</span>
                {t('Analysis.provenanceRest', { source: p.source, licence: p.licence ?? '', date: p.retrievedAt })}
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}
