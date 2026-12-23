'use client';

import { DEFAULT_RADIUS_M } from '@where2open/scoring';
import * as Tabs from '@radix-ui/react-tabs';
import { useTranslations } from 'next-intl';
import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, ApiRequestError } from '../lib/api';
import type { Translate } from '../lib/format';
import { freeLetter, inPinOrder, MAX_COMPARE, MAX_PINS, sitesFromResults, type Site } from '../lib/sites';
import type { BusinessType } from '../lib/types';
import AnalysisPanel from './AnalysisPanel';
import AskPanel from './AskPanel';
import ComparePanel, { type CompareState } from './ComparePanel';
import Controls from './Controls';
import DataPanel from './DataPanel';
import type { LayerName, LayerStatuses, Pin } from './MapView';
import { EmptyState, ErrorBox, Spinner } from './ui';

function MapLoading() {
  const t = useTranslations('Workbench');
  return (
    <div className="grid h-full place-items-center bg-canvas">
      <Spinner label={t('loadingMap')} />
    </div>
  );
}

const MapView = dynamic(() => import('./MapView'), { ssr: false, loading: () => <MapLoading /> });

type Tab = 'site' | 'compare' | 'ask';
const TAB_IDS: Tab[] = ['site', 'compare', 'ask'];

const IDLE: LayerStatuses = {
  competitors: { state: 'off', count: 0, truncated: false },
  education: { state: 'off', count: 0, truncated: false },
  khans: { state: 'off', count: 0, truncated: false },
  popgrid: { state: 'off', count: 0, truncated: false },
  streets: { state: 'off', count: 0, truncated: false },
};

export default function Workbench() {
  const t = useTranslations() as Translate;
  const [types, setTypes] = useState<BusinessType[]>([]);
  const [typesState, setTypesState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [typesError, setTypesError] = useState('');
  const [typeId, setTypeId] = useState('');
  const [radiusM, setRadiusM] = useState<number>(DEFAULT_RADIUS_M);
  const [layersOn, setLayersOn] = useState<Record<LayerName, boolean>>({
    competitors: true,
    education: false,
    khans: true,
    popgrid: false,
    streets: false,
  });
  const [statuses, setStatuses] = useState<LayerStatuses>(IDLE);
  const [sites, setSites] = useState<Site[]>([]);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [tab, setTab] = useState<Tab>('site');
  const [notice, setNotice] = useState<string | null>(null);
  const [compare, setCompare] = useState<CompareState>({ status: 'idle' });
  const [demo, setDemo] = useState<{ status: 'idle' | 'loading' | 'error'; message?: string }>({ status: 'idle' });
  const [fit, setFit] = useState<{ id: number; points: Array<[number, number]> } | null>(null);
  const counter = useRef(0);
  const latest = useRef({ sites, typeId, radiusM });
  latest.current = { sites, typeId, radiusM };

  const loadTypes = useCallback(async () => {
    setTypesState('loading');
    try {
      const items = await api.businessTypes();
      setTypes(items);
      setTypeId((current) => current || items[0]?.id || '');
      setTypesState('ready');
    } catch (e) {
      setTypesError(e instanceof ApiRequestError ? e.message : t('Workbench.loadTypesFailed'));
      setTypesState('error');
    }
  }, [t]);

  useEffect(() => {
    void loadTypes();
  }, [loadTypes]);

  const patchSite = (key: string, patch: Partial<Site>) =>
    setSites((all) => all.map((s) => (s.key === key ? { ...s, ...patch } : s)));

  const score = useCallback(
    async (key: string, lng: number, lat: number, radius: number, type: string) => {
      patchSite(key, { status: 'loading', error: undefined });
      try {
        const result = await api.analyse({ lng, lat, radiusM: radius, businessTypeId: type });
        patchSite(key, { status: 'ready', result });
      } catch (e) {
        patchSite(key, {
          status: 'error',
          error: e instanceof ApiRequestError ? e.message : t('Workbench.scoreFailed'),
        });
      }
    },
    [t],
  );

  const addSite = useCallback(
    (lng: number, lat: number) => {
      const { sites: current, typeId: type, radiusM: radius } = latest.current;
      if (!type) {
        setNotice(t('Workbench.chooseType'));
        return;
      }
      const letter = freeLetter(current);
      if (!letter) {
        setNotice(t('Workbench.maxPins', { max: MAX_PINS }));
        return;
      }
      setNotice(null);
      const key = `pin-${++counter.current}`;
      setSites((all) => [...all, { key, letter, lng, lat, radiusM: radius, typeId: type, status: 'loading' }]);
      setActiveKey(key);
      setTab('site');
      void score(key, lng, lat, radius, type);
    },
    [score, t],
  );

  async function loadDemo() {
    setDemo({ status: 'loading' });
    try {
      const res = await api.demoSites();
      if (!res.items.length) {
        setDemo({ status: 'error', message: t('Workbench.demoNone') });
        return;
      }
      const { added } = sitesFromResults(latest.current.sites, res.items, () => `pin-${++counter.current}`);
      if (added.length) {
        setSites((all) => [...all, ...added]);
        setActiveKey(added[0].key);
        setTab('site');
        setFit({ id: Date.now(), points: [...latest.current.sites, ...added].map((s) => [s.lat, s.lng]) });
      }
      setDemo({
        status: 'idle',
        message: added.length ? t('Workbench.demoLoaded', { count: added.length }) : t('Workbench.demoAlready'),
      });
    } catch (e) {
      setDemo({ status: 'error', message: e instanceof ApiRequestError ? e.message : t('Workbench.demoFailed') });
    }
  }

  function removeSite(key: string) {
    const gone = sites.find((s) => s.key === key);
    setSites((all) => all.filter((s) => s.key !== key));
    if (activeKey === key) setActiveKey(null);
    if (gone?.result) {
      const id = gone.result.id;
      setSelectedIds((ids) => ids.filter((x) => x !== id));
      if (compare.data?.items.some((i) => i.analysisId === id)) setCompare({ status: 'idle' });
    }
  }

  function toggleSelect(site: Site) {
    const id = site.result?.id;
    if (!id) return;
    setSelectedIds((ids) =>
      ids.includes(id) ? ids.filter((x) => x !== id) : ids.length < MAX_COMPARE ? [...ids, id] : ids,
    );
    setCompare({ status: 'idle' });
  }

  async function runCompare() {
    const ids = inPinOrder(sites, selectedIds).flatMap((s) => (s.result ? [s.result.id] : []));
    setCompare({ status: 'loading' });
    try {
      setCompare({ status: 'ready', data: await api.compare(ids) });
    } catch (e) {
      setCompare({ status: 'error', error: e instanceof ApiRequestError ? e.message : t('Workbench.compareFailed') });
    }
  }

  const active = sites.find((s) => s.key === activeKey) ?? null;
  const selectedSites = useMemo(() => inPinOrder(sites, selectedIds), [sites, selectedIds]);
  const askScope = selectedSites.length ? selectedSites : active?.result ? [active] : [];
  const type = types.find((t) => t.id === typeId);

  const pins: Pin[] = sites.map((s) => ({
    key: s.key,
    letter: s.letter,
    lng: s.lng,
    lat: s.lat,
    radiusM: s.radiusM,
    status: s.status,
    active: s.key === activeKey,
    selected: !!s.result && selectedIds.includes(s.result.id),
  }));

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center justify-between border-b border-line bg-surface px-4 py-2.5">
        <div>
          <h1 className="text-lg font-extrabold tracking-tight text-ink">{t('Workbench.pageTitle')}</h1>
          <p className="text-xs text-muted">{t('Header.tagline')}</p>
        </div>
        <div className="flex items-center gap-3">
          <p className="hidden text-xs text-muted xl:block">{t('Header.attribution')}</p>
          <DataPanel />
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <div className="relative h-[46vh] shrink-0 lg:h-auto lg:flex-1">
          <MapView
            businessType={type}
            layersOn={layersOn}
            pins={pins}
            onMapClick={addSite}
            onPinClick={(k) => {
              setActiveKey(k);
              setTab('site');
            }}
            onStatus={setStatuses}
            fit={fit}
          />
          {notice && (
            <p
              role="status"
              className="absolute left-1/2 top-3 z-[1000] -translate-x-1/2 rounded-lg bg-ink px-4 py-2 text-white shadow-lg"
            >
              {notice}
            </p>
          )}
        </div>

        <aside
          className="min-h-0 w-full overflow-y-auto border-t border-line bg-canvas p-3 lg:w-[440px] lg:border-l lg:border-t-0"
          aria-label={t('Workbench.controlsAndResults')}
        >
          {typesState === 'loading' && <Spinner label={t('Workbench.connecting')} />}
          {typesState === 'error' && <ErrorBox message={typesError} onRetry={() => void loadTypes()} />}
          {typesState === 'ready' && (
            <div className="space-y-3">
              <Controls
                types={types}
                typeId={typeId}
                onType={setTypeId}
                radiusM={radiusM}
                onRadius={setRadiusM}
                layersOn={layersOn}
                onLayer={(name, on) => setLayersOn((l) => ({ ...l, [name]: on }))}
                statuses={statuses}
                onScoreCoords={addSite}
                busy={sites.some((s) => s.status === 'loading')}
                onLoadDemo={() => void loadDemo()}
                demo={demo}
              />

              <Tabs.Root value={tab} onValueChange={(v) => setTab(v as Tab)} className="space-y-3">
                <nav aria-label={t('Workbench.resultsNav')} className="sticky top-0 z-10 -mx-3 bg-canvas px-3 py-1">
                  <Tabs.List className="flex gap-1 rounded-xl bg-surface p-1 shadow-sm">
                    {TAB_IDS.map((id) => (
                      <Tabs.Trigger
                        key={id}
                        value={id}
                        className="flex-1 rounded-lg px-3 py-1.5 font-semibold text-ink-soft hover:bg-brand-soft data-[state=active]:bg-brand data-[state=active]:text-white"
                      >
                        {t(`Workbench.tabs.${id}`)}
                        {id === 'compare' && selectedIds.length > 0 ? ` (${selectedIds.length})` : ''}
                      </Tabs.Trigger>
                    ))}
                  </Tabs.List>
                </nav>

                <Tabs.Content value="site" className="space-y-3">
                  {sites.length > 0 && (
                    <ul className="flex flex-wrap gap-2" aria-label={t('Workbench.yourPins')}>
                      {sites.map((s) => (
                        <li key={s.key}>
                          <button
                            type="button"
                            onClick={() => setActiveKey(s.key)}
                            aria-pressed={s.key === activeKey}
                            className={`rounded-full border px-3 py-1 font-semibold ${s.key === activeKey ? 'border-brand bg-brand text-white' : 'border-line bg-surface'}`}
                          >
                            {t('Common.pin', { letter: s.letter })}
                            {s.status === 'ready' && s.result
                              ? ` · ${s.result.total ?? '–'}`
                              : s.status === 'loading'
                                ? ' · …'
                                : ` · ${t('Workbench.pinStatusFailed')}`}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  {active ? (
                    <AnalysisPanel
                      site={active}
                      selected={!!active.result && selectedIds.includes(active.result.id)}
                      canSelectMore={selectedIds.length < MAX_COMPARE}
                      onToggleSelect={() => toggleSelect(active)}
                      onRemove={() => removeSite(active.key)}
                      onRetry={() => void score(active.key, active.lng, active.lat, active.radiusM, active.typeId)}
                    />
                  ) : (
                    <EmptyState title={t('Workbench.emptyTitle')}>{t('Workbench.emptyBody')}</EmptyState>
                  )}
                </Tabs.Content>
                <Tabs.Content value="compare" className="space-y-3">
                  <ComparePanel
                    selected={selectedSites}
                    state={compare}
                    onCompare={() => void runCompare()}
                    onFocus={(k) => {
                      setActiveKey(k);
                      setTab('site');
                    }}
                  />
                </Tabs.Content>
                <Tabs.Content value="ask" className="space-y-3">
                  <AskPanel scope={askScope} />
                </Tabs.Content>
              </Tabs.Root>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
