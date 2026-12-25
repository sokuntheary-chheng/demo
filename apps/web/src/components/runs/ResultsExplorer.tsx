'use client';

import { type RunResultsView, type RunView } from '@where2open/contracts';
import { radiusLabel } from '@where2open/scoring';
import { useTranslations } from 'next-intl';
import dynamic from 'next/dynamic';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link } from '../../i18n/navigation';
import { STREETS_MIN_ZOOM, type StreetsStatus } from '../../lib/streets';
import { FACTOR_ORDER } from '../../lib/rerank';
import { useAnalysis, useKhans } from '../../lib/queries';
import DataPanel from '../DataPanel';
import { useCompare } from '../shell/CompareTray';
import AdvisorPanel from './AdvisorPanel';
import { Badge } from '../ui';
import MapFinder, { type FoundPlace } from './MapFinder';
import type { MapFocus, MapNearby, MapSite } from './ResultsMap';

const ResultsMap = dynamic(() => import('./ResultsMap'), {
  ssr: false,
  loading: () => <div className="h-full min-h-72 rounded-xl bg-canvas" />,
});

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

  const items = results.sites;
  const weights = run.summary.weights;
  const existingScore = results.existing?.score ?? null;
  const scoringRadiusM = run.summary.radiusM ?? null;

  const active = items.find((i) => i.analysisId === selected) ?? items[0] ?? null;
  useEffect(() => {
    if (active && active.analysisId !== selected) setSelected(active.analysisId);
  }, [active, selected]);

  const analysis = useAnalysis(active?.analysisId);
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
    key: i.analysisId,
    rank: i.rank,
    lng: i.lng,
    lat: i.lat,
    active: i.analysisId === active?.analysisId,
    tone: scoreTier(i.score),
  }));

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

  function sideNote(item: (typeof items)[number]) {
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
              {results.existing ? t('alternatives') : t('topSites', { count: items.length })}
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
              const isActive = item.analysisId === active?.analysisId;
              return (
                <li
                  key={item.analysisId}
                  id={`site-${item.analysisId}`}
                  className={`scroll-mt-4 rounded-xl border bg-surface transition-colors ${
                    isActive ? 'border-brand shadow-sm ring-1 ring-brand/30' : 'border-line hover:border-brand/40'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelected(item.analysisId)}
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
                    <Link href={`/analyses/${run.id}/sites/${item.analysisId}`} className="text-sm font-semibold text-brand">
                      {t('details')}
                    </Link>
                    {item.confidence ? (
                      <Badge tone={CONFIDENCE_TONE[item.confidence as Confidence]}>
                        {conf(item.confidence)}
                      </Badge>
                    ) : (
                      <Badge tone="neutral">{t('noConfidence')}</Badge>
                    )}
                    <label className="ml-auto inline-flex cursor-pointer items-center gap-1.5 text-sm">
                      <input
                        type="checkbox"
                        checked={compare.has(item.analysisId)}
                        disabled={!compare.has(item.analysisId) && compare.full}
                        onChange={() => compare.toggle(item.analysisId)}
                        className="h-4 w-4 accent-teal"
                      />
                      {t('addToCompare', { rank: item.rank })}
                    </label>
                  </div>
                </li>
              );
            })}
          </ol>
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
                sites={mapSites}
                existing={results.existing ? { lng: results.existing.lng, lat: results.existing.lat } : null}
                circleAt={active ? { lng: active.lng, lat: active.lat } : null}
                nearby={nearby}
                onPick={pickFromMap}
                label={t('mapLabel')}
                fitKey={items.map((i) => i.analysisId).join('|')}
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
            {active && (
              <p className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-canvas px-3 py-2 text-sm lg:hidden">
                <span className="min-w-0 truncate">
                  <span className="sr-only">{t('selectedSite')}: </span>
                  <strong className="tabular-nums">#{active.rank}</strong> {active.khan ?? t('unknownArea')}
                </span>
                <span className="shrink-0 font-bold tabular-nums">{active.score ?? '–'}/100</span>
              </p>
            )}
          </div>

          {active && (
            <AdvisorPanel
              runId={run.id}
              analysisIds={[active.analysisId]}
              names={[active.khan ? `#${active.rank} ${active.khan}` : `#${active.rank}`]}
            />
          )}
        </div>
      </div>
    </div>
  );
}
