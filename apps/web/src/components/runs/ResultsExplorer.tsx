'use client';

import { MIN_SITE_SPACING_M, type RunResultsView, type RunSite, type RunView } from '@where2open/contracts';
import { radiusLabel } from '@where2open/scoring';
import { useTranslations } from 'next-intl';
import dynamic from 'next/dynamic';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useRouter } from '../../i18n/navigation';
import { ApiRequestError } from '../../lib/api';
import { NO_FILTERS, filterAreas, rankAreas, tierOf, toAreas, type Area, type AreaFilters, type SortKey } from '../../lib/areaCells';
import { factorLists } from '../../lib/clientFactors';
import { useDisplay } from '../../lib/use-display';
import { STREETS_MIN_ZOOM, type StreetsStatus } from '../../lib/streets';
import { FACTOR_ORDER, samePlace } from '../../lib/rerank';
import { useAnalysis, useKhans, useOpenDetails, useRunCells } from '../../lib/queries';
import DataPanel from '../DataPanel';
import { useCompare } from '../shell/CompareTray';
import AdvisorPanel from './AdvisorPanel';
import { Badge, ErrorBox, Spinner } from '../ui';
import AreaCharts from './AreaCharts';
import AreaControls from './AreaControls';
import AreaPanel from './AreaPanel';
import MapFinder, { type FoundPlace } from './MapFinder';
import type { MapFocus, MapNearby, MapSite, MapSquare } from './ResultsMap';

const ResultsMap = dynamic(() => import('./ResultsMap'), {
  ssr: false,
  loading: () => <div className="h-full min-h-72 rounded-xl bg-canvas" />,
});

const PAGE = 10;
const MAX_LISTED = 50;

interface Item {
  key: string;
  rank: number;
  lng: number;
  lat: number;
  score: number | null;
  khan: string | null;
  confidence: Confidence | null;
  factors: Record<string, number | null>;
  strengths: string[];
  weaknesses: string[];
  /** The full analysis, when one has been stored for this place. */
  stored: RunSite | null;
  area: Area | null;
}

type Confidence = 'high' | 'medium' | 'low';

const CONFIDENCE_TONE: Record<Confidence, 'teal' | 'amber' | 'danger'> = {
  high: 'teal',
  medium: 'amber',
  low: 'danger',
};

type Tier = 'strong' | 'good' | 'fair' | 'weak' | 'none';

const TIERS: Exclude<Tier, 'none'>[] = ['strong', 'good', 'fair', 'weak'];

const TIER_DOT: Record<Tier, string> = {
  strong: 'bg-teal',
  good: 'bg-brand',
  fair: 'bg-amber',
  weak: 'bg-danger',
  none: 'bg-muted',
};

const TIER_PILL: Record<Tier, string> = {
  strong: 'bg-teal-soft text-teal',
  good: 'bg-brand-soft text-brand-dark',
  fair: 'bg-amber-soft text-amber',
  weak: 'bg-danger-soft text-danger',
  none: 'bg-canvas text-ink-soft',
};

/** Colour bands for reading a 0 to 100 score at a glance. They are a visual aid and change no score. */
function scoreTier(score: number | null): Tier {
  if (score === null) return 'none';
  if (score >= 80) return 'strong';
  if (score >= 60) return 'good';
  if (score >= 40) return 'fair';
  return 'weak';
}

function geometryBounds(geometry: GeoJSON.Geometry | null | undefined): [[number, number], [number, number]] | null {
  let south = Infinity;
  let west = Infinity;
  let north = -Infinity;
  let east = -Infinity;
  const walk = (c: unknown) => {
    if (!Array.isArray(c)) return;
    if (typeof c[0] === 'number' && typeof c[1] === 'number') {
      west = Math.min(west, c[0]);
      east = Math.max(east, c[0]);
      south = Math.min(south, c[1]);
      north = Math.max(north, c[1]);
      return;
    }
    c.forEach(walk);
  };
  if (geometry && 'coordinates' in geometry) walk(geometry.coordinates);
  return Number.isFinite(south) ? [[south, west], [north, east]] : null;
}

function csvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return String(value);
  const text = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function fileSlug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'analysis';
}

function FactorBars({ factors }: { factors: Record<string, number | null> }) {
  const t = useTranslations('Results');
  const full = useTranslations('Factors');
  const short = useTranslations('FactorsShort');
  const text = (k: string) => {
    const v = factors[k];
    return typeof v === 'number'
      ? t('factorBar', { factor: full(k), value: Math.round(v) })
      : t('factorMissing', { factor: full(k) });
  };
  return (
    <span
      role="img"
      aria-label={t('barsLabel', { list: FACTOR_ORDER.map(text).join(', ') })}
      className="mt-2 grid grid-cols-5 gap-1.5"
    >
      {FACTOR_ORDER.map((k) => {
        const v = factors[k];
        const known = typeof v === 'number';
        const tone = !known ? '' : v >= 65 ? 'bg-teal' : v < 45 ? 'bg-danger' : 'bg-brand';
        return (
          <span key={k} title={text(k)} className="grid gap-0.5">
            <span
              className={`h-1.5 overflow-hidden rounded-full ${known ? 'bg-canvas' : 'border border-dashed border-line'}`}
            >
              {known && <span className={`block h-full rounded-full ${tone}`} style={{ width: `${v}%` }} />}
            </span>
            <span aria-hidden className="truncate text-[10px] leading-none text-muted">
              {short(k)}
            </span>
          </span>
        );
      })}
    </span>
  );
}

function LayerToggle({
  checked,
  onChange,
  swatch,
  children,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  swatch: ReactNode;
  children: ReactNode;
}) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-1 text-xs hover:bg-brand-soft has-[:checked]:border-brand/50 has-[:checked]:bg-brand-soft">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-3.5 w-3.5 accent-brand"
      />
      {swatch}
      {children}
    </label>
  );
}

export default function ResultsExplorer({ run, results }: { run: RunView; results: RunResultsView }) {
  const t = useTranslations('Results');
  const factors = useTranslations('Factors');
  const conf = useTranslations('Run.confidence');
  const compare = useCompare();
  const router = useRouter();
  const display = useDisplay();
  const areasText = useTranslations('Results.areas');
  const cells = useRunCells(run.id, true);
  const open = useOpenDetails(run.id);
  const [sort, setSort] = useState<SortKey>('score');
  const [filters, setFilters] = useState<AreaFilters>(NO_FILTERS);
  const [shown, setShown] = useState(PAGE);
  const [showSquares, setShowSquares] = useState(true);
  const [openFailed, setOpenFailed] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [view, setView] = useState<'list' | 'map'>('list');
  const [show500, setShow500] = useState(true);
  const [show1k, setShow1k] = useState(true);
  const [showCompetitors, setShowCompetitors] = useState(true);
  const [showMagnets, setShowMagnets] = useState(true);
  const [showStreets, setShowStreets] = useState(false);
  const [streets, setStreets] = useState<StreetsStatus>({ state: 'off' });
  const [query, setQuery] = useState('');
  const [full, setFull] = useState(false);
  const [khanCode, setKhanCode] = useState<string | null>(null);
  const [foundPlace, setFoundPlace] = useState<FoundPlace | null>(null);
  const [focus, setFocus] = useState<MapFocus | null>(null);
  const focusKey = useRef(0);
  const fullButton = useRef<HTMLButtonElement>(null);
  const exitButton = useRef<HTMLButtonElement>(null);
  const khans = useKhans();
  const khanFeature = khans.data?.features.find((f) => f.properties?.code === khanCode) ?? null;

  const weights = run.summary.weights;
  const existingScore = results.existing?.score ?? null;
  const scoringRadiusM = run.summary.radiusM ?? null;
  const hasCounts = cells.data?.hasCounts ?? false;
  const existingAt = results.existing ? { lng: results.existing.lng, lat: results.existing.lat } : null;

  const areas = useMemo(() => (cells.data ? toAreas(cells.data) : []), [cells.data]);
  const matching = useMemo(() => filterAreas(areas, filters), [areas, filters]);
  const khanNames = useMemo(
    () => new Map((khans.data?.features ?? []).map((f) => [String(f.properties?.code), String(f.properties?.name)])),
    [khans.data],
  );
  const khanName = (code: string | null) => (code && khanNames.get(code)) || t('unknownArea');
  const khanOptions = useMemo(
    () =>
      [...new Set(areas.map((a) => a.khanCode).filter((c): c is string => c !== null))]
        .map((code) => ({ code, name: khanNames.get(code) ?? code }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [areas, khanNames],
  );

  function toItem(area: Area, rank: number): Item {
    const stored = results.sites.find((s) => samePlace(s, area)) ?? null;
    const lists = factorLists(area.factors);
    return {
      key: `cell-${area.index}`,
      rank,
      lng: area.lng,
      lat: area.lat,
      score: stored?.score ?? Math.round(area.score),
      confidence: stored?.confidence ?? null,
      khan: stored?.khan ?? (area.khanCode ? (khanNames.get(area.khanCode) ?? null) : null),
      factors: stored?.factors ?? area.factors,
      strengths: stored?.strengths ?? lists.strengths,
      weaknesses: stored?.weaknesses ?? lists.weaknesses,
      stored,
      area,
    };
  }

  const ranked = useMemo(
    () => rankAreas(matching, sort, MAX_LISTED, MIN_SITE_SPACING_M, existingAt),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [matching, sort, existingAt?.lng, existingAt?.lat],
  );
  const items: Item[] = cells.data
    ? ranked.slice(0, shown).map((a, i) => toItem(a, i + 1))
    : results.sites.map((s) => ({ ...s, key: s.analysisId, stored: s, area: null }));

  const picked = selected?.startsWith('cell-') ? areas.find((a) => `cell-${a.index}` === selected) : undefined;
  const active = items.find((i) => i.key === selected) ?? (picked ? toItem(picked, 0) : (items[0] ?? null));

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
    tone: scoreTier(i.score),
  }));
  const squares: MapSquare[] = useMemo(
    () => (showSquares ? matching.map((a) => ({ key: a.index, lng: a.lng, lat: a.lat, tone: tierOf(a.score) })) : []),
    [matching, showSquares],
  );

  useEffect(() => {
    if (!full) return;
    const trigger = fullButton.current;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) setFull(false);
    };
    document.addEventListener('keydown', onKey);
    exitButton.current?.focus();
    return () => {
      document.removeEventListener('keydown', onKey);
      trigger?.focus();
    };
  }, [full]);

  function chooseKhan(code: string | null) {
    setKhanCode(code);
    focusKey.current += 1;
    const feature = khans.data?.features.find((f) => f.properties?.code === code);
    const bounds = code ? geometryBounds(feature?.geometry) : null;
    setFocus(bounds ? { key: focusKey.current, bounds } : { key: focusKey.current, reset: true });
  }

  function choosePlace(place: FoundPlace | null) {
    setFoundPlace(place);
    if (!place) return;
    focusKey.current += 1;
    setFocus({ key: focusKey.current, point: { lng: place.lng, lat: place.lat }, zoom: 17 });
  }

  function changeView(next: () => void) {
    next();
    setShown(PAGE);
    setSelected(null);
  }

  async function openDetails(area: Area) {
    setOpenFailed(null);
    try {
      const { analysisId } = await open.mutateAsync(area.index);
      router.push(`/analyses/${run.id}/sites/${analysisId}`);
    } catch (e) {
      setOpenFailed(e instanceof ApiRequestError && e.code === 'details_limit' ? areasText('detailsLimit') : t('openFailed'));
    }
  }

  function detailsAction(item: Item) {
    if (item.stored) {
      return (
        <Link href={`/analyses/${run.id}/sites/${item.stored.analysisId}`} className="text-sm font-semibold text-brand">
          {t('details')}
        </Link>
      );
    }
    return (
      <button
        type="button"
        disabled={open.isPending}
        onClick={() => item.area && void openDetails(item.area)}
        className="text-sm font-semibold text-brand disabled:opacity-60"
      >
        {open.isPending ? t('opening') : t('details')}
      </button>
    );
  }

  function figures(area: Area | null) {
    if (!area || !hasCounts) return null;
    const value = (n: number | null) => (n === null ? areasText('noData') : display.number(n));
    return (
      <span className="mt-2 block text-xs tabular-nums text-ink-soft">
        {areasText('cardFigures', {
          residents: value(area.residents),
          competitors: value(area.competitors),
          magnets: value(area.magnets),
          busStops: value(area.busStops),
        })}
      </span>
    );
  }

  function sangkatText(area: Area) {
    const sangkat = area.sangkatPcode ? cells.data?.sangkats[area.sangkatPcode] : undefined;
    return sangkat ? areasText('sangkat', { name: sangkat.name, khan: khanName(sangkat.khanCode) }) : null;
  }

  function pickFromMap(key: string) {
    setSelected(key);
    window.requestAnimationFrame(() => document.getElementById(`site-${key}`)?.scrollIntoView({ block: 'nearest' }));
  }

  const radiusText = scoringRadiusM ? radiusLabel(scoringRadiusM) : null;
  const scoringTag = (
    <span className="rounded bg-brand px-1 text-[10px] font-bold uppercase leading-4 text-white">
      {t('scoringRadius')}
    </span>
  );
  const circleSwatch = (scoring: boolean) => (
    <span
      aria-hidden
      className={`inline-block h-0 w-5 border-t-2 ${scoring ? 'border-brand' : 'border-dashed border-muted'}`}
    />
  );

  function sideNote(item: Item) {
    if (existingScore !== null && item.score !== null) {
      const delta = item.score - existingScore;
      return (
        <span className={`text-[11px] tabular-nums ${delta > 0 ? 'font-semibold text-teal' : 'text-muted'}`}>
          {t('vsYours', { delta: `${delta > 0 ? '+' : ''}${delta}` })}
        </span>
      );
    }
    return null;
  }

  const needle = query.trim().toLowerCase();
  const visible = needle
    ? items.filter(
        (i) =>
          (i.khan ?? t('unknownArea')).toLowerCase().includes(needle) ||
          String(i.rank) === needle.replace(/^#/, ''),
      )
    : items;

  function exportCsv() {
    const header = [
      'rank',
      'district',
      'latitude',
      'longitude',
      'score',
      'confidence',
      ...FACTOR_ORDER.map((k) => `${k}_score`),
      'ranking',
      'scoring_radius_m',
      'weights',
      'analysis',
      'datasets',
      'exported_on',
      'residents',
      'similar_places',
      'customer_places',
      'commercial_places',
      'bus_stops',
      'major_road_m',
      'nearest_major_road_m',
      'sangkat',
    ];
    const weightsText = FACTOR_ORDER.map((k) => `${k}=${weights?.[k] ?? ''}`).join(' ');
    const rows = items.map((i) => [
      i.rank,
      i.khan ?? '',
      i.lat.toFixed(6),
      i.lng.toFixed(6),
      i.score,
      i.confidence ?? '',
      ...FACTOR_ORDER.map((k) => (typeof i.factors[k] === 'number' ? Math.round(i.factors[k]!) : '')),
      'saved',
      scoringRadiusM,
      weightsText,
      run.name,
      (run.summary.datasets ?? []).join('; '),
      new Date().toISOString().slice(0, 10),
      i.area?.residents,
      i.area?.competitors,
      i.area?.magnets,
      i.area?.commercialPlaces,
      i.area?.busStops,
      i.area?.roadLengthM,
      i.area?.roadDistanceM,
      (i.area?.sangkatPcode && cells.data?.sangkats[i.area.sangkatPcode]?.name) || '',
    ]);
    const text = [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([`\uFEFF${text}\r\n`], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `${fileSlug(run.name)}-top-sites.csv`;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] xl:items-start">
        <div
          role="group"
          aria-label={t('viewSwitch')}
          className="grid grid-cols-2 gap-1 rounded-lg bg-canvas p-1 lg:hidden"
        >
          {(['list', 'map'] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              onClick={() => setView(v)}
              className={`rounded-md px-3 py-2 text-sm font-semibold ${
                view === v ? 'bg-surface text-brand shadow-sm' : 'text-ink-soft hover:bg-surface/60'
              }`}
            >
              {t(v === 'list' ? 'viewList' : 'viewMap')}
            </button>
          ))}
        </div>

        <section aria-labelledby="top-sites-title" className={view === 'map' ? 'hidden lg:block' : ''}>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h2 id="top-sites-title" className="text-base font-semibold">
              {results.existing ? t('alternatives') : areasText('listTitle', { count: items.length })}
            </h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={exportCsv}
                disabled={items.length === 0}
                className="rounded-lg border border-line bg-surface px-3 py-2 text-sm font-semibold text-brand hover:bg-brand-soft disabled:opacity-60"
              >
                {t('exportCsv')}
              </button>
              <DataPanel />
            </div>
          </div>
          {cells.isPending && <Spinner label={t('loadingCells')} />}
          {cells.isError && <ErrorBox message={areasText('cellsFailed')} onRetry={() => void cells.refetch()} />}
          {cells.data && (
            <>
              <AreaControls
                sort={sort}
                filters={filters}
                khans={khanOptions}
                hasCounts={hasCounts}
                onSort={(v) => changeView(() => setSort(v))}
                onFilters={(v) => changeView(() => setFilters(v))}
              />
              {!hasCounts && <p className="mb-2 rounded-lg bg-amber-soft px-3 py-2 text-sm">{areasText('olderRun')}</p>}
              <p role="status" className="mb-2 text-xs text-muted">
                {areasText('matching', { matching: matching.length, total: areas.length })}
              </p>
            </>
          )}
          {openFailed && <ErrorBox message={openFailed} />}
          <label className="mb-2 block">
            <span className="sr-only">{t('searchLabel')}</span>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('search')}
              className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm"
            />
          </label>
          <ol aria-label={t('listLabel')} className="grid gap-2">
            {visible.map((item) => {
              const isActive = item.key === active?.key;
              return (
                <li
                  key={item.key}
                  id={`site-${item.key}`}
                  className={`scroll-mt-4 rounded-xl border bg-surface transition-colors ${
                    isActive ? 'border-brand shadow-sm ring-1 ring-brand/30' : 'border-line hover:border-brand/40'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelected(item.key)}
                    aria-pressed={isActive}
                    className="block w-full rounded-t-xl p-3 text-left"
                  >
                    <span className="flex items-start gap-2.5">
                      <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-sm font-bold tabular-nums text-white ${TIER_DOT[scoreTier(item.score)]}`}>
                        {item.rank}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-x-2">
                          <span className="truncate font-semibold">{item.khan ?? t('unknownArea')}</span>
                        </span>
                        <span className="block text-xs tabular-nums text-muted">
                          {item.lat.toFixed(4)}, {item.lng.toFixed(4)}
                        </span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span
                          className={`inline-block rounded-md px-1.5 py-0.5 text-xl font-extrabold leading-none tabular-nums ${TIER_PILL[scoreTier(item.score)]}`}
                        >
                          {item.score ?? '–'}
                          <span className="text-xs font-normal opacity-80">/100</span>
                          {item.score !== null && <span className="sr-only"> {t(`tierWord.${scoreTier(item.score)}`)}</span>}
                        </span>
                        {sideNote(item)}
                      </span>
                    </span>
                    <FactorBars factors={item.factors} />
                    {figures(item.area)}
                    {isActive && (
                      <span className="mt-2 block text-sm text-ink-soft">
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
                      </span>
                    )}
                  </button>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line px-3 py-2">
                    {detailsAction(item)}
                    {item.confidence ? (
                      <Badge tone={CONFIDENCE_TONE[item.confidence as Confidence]}>
                        {conf(item.confidence)}
                      </Badge>
                    ) : (
                      <Badge tone="neutral">{t('noConfidence')}</Badge>
                    )}
                    {item.stored && (
                      <label className="ml-auto inline-flex cursor-pointer items-center gap-1.5 text-sm">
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
          {cells.data && items.length < ranked.length && (
            <button
              type="button"
              onClick={() => setShown((n) => Math.min(MAX_LISTED, n + PAGE))}
              className="mt-2 w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm font-semibold text-brand hover:bg-brand-soft"
            >
              {areasText('loadMore')}
            </button>
          )}
          {cells.data && <p className="mt-2 text-xs text-muted">{areasText('spacing')}</p>}
          {items.length === 0 && <p className="text-muted">{t('noSites')}</p>}
          {items.length > 0 && visible.length === 0 && <p className="text-muted">{t('noMatch')}</p>}
        </section>

        <div
          className={`grid gap-4 lg:sticky lg:top-4 lg:max-h-[calc(100dvh-2rem)] lg:self-start lg:overflow-y-auto lg:p-0.5 ${
            full ? 'relative z-[3000]' : ''
          }`}
        >
          <div
            role={full ? 'region' : undefined}
            aria-label={full ? t('mapFullscreen') : undefined}
            className={
              full
                ? 'fixed inset-0 flex flex-col gap-2 overflow-y-auto bg-surface p-3 sm:p-4'
                : view === 'list'
                  ? 'hidden lg:block'
                  : ''
            }
          >
            {full && (
              <div className="flex items-center justify-between gap-2">
                <p className="text-base font-semibold">{t('mapFullscreen')}</p>
                <button
                  ref={exitButton}
                  type="button"
                  onClick={() => setFull(false)}
                  className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-sm font-semibold hover:bg-brand-soft"
                >
                  {t('exitFullscreen')}
                  <kbd className="rounded border border-line bg-canvas px-1.5 text-xs font-medium text-ink-soft">Esc</kbd>
                </button>
              </div>
            )}
            <MapFinder khan={khanCode} onKhan={chooseKhan} onPlace={choosePlace} hasPlace={foundPlace !== null} />
            <div
              className={`relative ${
                full ? 'min-h-0 flex-1' : 'h-[min(62dvh,34rem)] min-h-80 lg:h-[24rem] xl:h-[min(26rem,50dvh)]'
              } ${full ? '' : 'mt-2'}`}
            >
              <ResultsMap
                squares={squares}
                selectedSquare={active?.area?.index ?? null}
                onPickSquare={(index) => setSelected(`cell-${index}`)}
                sites={mapSites}
                existing={results.existing ? { lng: results.existing.lng, lat: results.existing.lat } : null}
                circleAt={active ? { lng: active.lng, lat: active.lat } : null}
                nearby={nearby}
                onPick={pickFromMap}
                label={t('mapLabel')}
                fitKey={items.map((i) => i.key).join('|')}
                scoringRadiusM={scoringRadiusM}
                show500={show500}
                show1k={show1k}
                showCompetitors={showCompetitors}
                showMagnets={showMagnets}
                focus={focus}
                outline={khanFeature}
                searchPoint={foundPlace}
                showStreets={showStreets}
                onStreetsStatus={setStreets}
              />
              <button
                ref={fullButton}
                type="button"
                onClick={() => setFull((v) => !v)}
                aria-label={full ? t('exitFullscreen') : t('enterFullscreen')}
                title={full ? t('exitFullscreen') : t('enterFullscreen')}
                className="absolute right-2 top-2 z-[1000] grid h-9 w-9 place-items-center rounded-lg border border-line bg-surface text-ink shadow hover:bg-brand-soft"
              >
                <svg
                  aria-hidden
                  viewBox="0 0 20 20"
                  width="18"
                  height="18"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  {full ? <path d="M9 4v5H4M11 4v5h5M9 16v-5H4M11 16v-5h5" /> : <path d="M4 9V4h5M16 9V4h-5M4 11v5h5M16 11v5h-5" />}
                </svg>
              </button>
            </div>
            <div role="group" aria-label={t('layers')} className="mt-2 flex flex-wrap gap-1.5">
              <LayerToggle checked={show500} onChange={setShow500} swatch={circleSwatch(scoringRadiusM === 500)}>
                {t('layer500')}
                {scoringRadiusM === 500 && scoringTag}
              </LayerToggle>
              <LayerToggle checked={show1k} onChange={setShow1k} swatch={circleSwatch(scoringRadiusM === 1000)}>
                {t('layer1k')}
                {scoringRadiusM === 1000 && scoringTag}
              </LayerToggle>
              <LayerToggle
                checked={showCompetitors}
                onChange={setShowCompetitors}
                swatch={<span aria-hidden className="inline-block h-2.5 w-2.5 rounded-full bg-danger" />}
              >
                {t('competitors')}
              </LayerToggle>
              <LayerToggle
                checked={showMagnets}
                onChange={setShowMagnets}
                swatch={<span aria-hidden className="inline-block h-2.5 w-2.5 rounded-full bg-teal" />}
              >
                {t('magnets')}
              </LayerToggle>
              <LayerToggle
                checked={showSquares}
                onChange={setShowSquares}
                swatch={<span aria-hidden className="inline-block h-2.5 w-2.5 rounded-sm bg-teal/50" />}
              >
                {areasText('squaresLayer')}
              </LayerToggle>
              <LayerToggle
                checked={showStreets}
                onChange={setShowStreets}
                swatch={<span aria-hidden className="inline-block h-0.5 w-3 rounded bg-ink-soft" />}
              >
                {t('streets.label')}
              </LayerToggle>
            </div>
            {showStreets && (
              <p role="status" className="mt-1 text-xs text-muted">
                {streets.state === 'zoom' && t('streets.zoom', { zoom: STREETS_MIN_ZOOM })}
                {streets.state === 'loading' && t('streets.loading')}
                {streets.state === 'error' && t('streets.error')}
                {streets.state === 'ready' &&
                  `${t('streets.shown', { count: streets.count })}${streets.truncated ? t('streets.truncated') : ''}`}{' '}
                {t('streets.note')}
              </p>
            )}
            <ul aria-label={t('tiers.label')} className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
              {TIERS.map((k) => (
                <li key={k} className="inline-flex items-center gap-1">
                  <span aria-hidden className={`h-2.5 w-2.5 rounded-full ${TIER_DOT[k]}`} />
                  {t(`tiers.${k}`)}
                </li>
              ))}
            </ul>
            {radiusText && (
              <p className="mt-2 text-xs text-muted">
                {scoringRadiusM !== 500 && scoringRadiusM !== 1000 && (
                  <span className="mr-1 inline-flex items-center gap-1">
                    {circleSwatch(true)}
                    {scoringTag}
                  </span>
                )}
                {t('radiusNote', { radius: radiusText })}
              </p>
            )}
            {active?.area && (
              <AreaPanel
                area={active.area}
                title={active.rank ? `#${active.rank} ${active.khan ?? t('unknownArea')}` : areasText('selected')}
                khan={active.khan ?? t('unknownArea')}
                sangkat={sangkatText(active.area)}
                hasCounts={hasCounts}
                radius={radiusText}
                action={detailsAction(active)}
              />
            )}
          </div>

          {active?.stored && (
            <AdvisorPanel
              runId={run.id}
              analysisIds={[active.stored.analysisId]}
              names={[`${active.rank ? `#${active.rank} ` : ''}${active.khan ?? t('unknownArea')}`]}
            />
          )}
        </div>
      </div>
      {cells.data && areas.length > 0 && <AreaCharts areas={matching} khanName={khanName} />}
      {cells.data?.sangkatSource && (
        <p className="text-xs text-muted">
          {areasText('sangkatSource', {
            source: cells.data.sangkatSource.source,
            licence: cells.data.sangkatSource.licence ?? '',
            date: cells.data.sangkatSource.retrievedAt,
          })}
        </p>
      )}
    </div>
  );
}
