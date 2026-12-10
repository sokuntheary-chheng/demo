'use client';

import { DEFAULT_RADIUS_M } from '@where2open/scoring';
import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, ApiRequestError } from '../lib/api';
import { freeLetter, inPinOrder, MAX_COMPARE, MAX_PINS, sitesFromResults, type Site } from '../lib/sites';
import type { BusinessType } from '../lib/types';
import AnalysisPanel from './AnalysisPanel';
import AskPanel from './AskPanel';
import ComparePanel, { type CompareState } from './ComparePanel';
import Controls from './Controls';
import DataPanel from './DataPanel';
import type { LayerName, LayerStatuses, Pin } from './MapView';
import { EmptyState, ErrorBox, Spinner } from './ui';

const MapView = dynamic(() => import('./MapView'), {
  ssr: false,
  loading: () => <div className="grid h-full place-items-center bg-canvas"><Spinner label="Loading the map…" /></div>,
});

type Tab = 'site' | 'compare' | 'ask';
const TABS: Array<{ id: Tab; label: string }> = [
  { id: 'site', label: 'Analysis' },
  { id: 'compare', label: 'Compare' },
  { id: 'ask', label: 'Ask why' },
];

const IDLE: LayerStatuses = {
  competitors: { state: 'off', count: 0, truncated: false },
  education: { state: 'off', count: 0, truncated: false },
  khans: { state: 'off', count: 0, truncated: false },
  popgrid: { state: 'off', count: 0, truncated: false },
};

export default function Workbench() {
  const [types, setTypes] = useState<BusinessType[]>([]);
  const [typesState, setTypesState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [typesError, setTypesError] = useState('');
  const [typeId, setTypeId] = useState('');
  const [radiusM, setRadiusM] = useState<number>(DEFAULT_RADIUS_M);
  const [layersOn, setLayersOn] = useState<Record<LayerName, boolean>>({ competitors: true, education: false, khans: true, popgrid: false });
  const [statuses, setStatuses] = useState<LayerStatuses>(IDLE);
  const [sites, setSites] = useState<Site[]>([]);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [tab, setTab] = useState<Tab>('site');
  const [notice, setNotice] = useState<string | null>(null);
  const [dataOpen, setDataOpen] = useState(false);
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
      setTypesError(e instanceof ApiRequestError ? e.message : 'Could not load business types.');
      setTypesState('error');
    }
  }, []);

  useEffect(() => {
    void loadTypes();
  }, [loadTypes]);

  const patchSite = (key: string, patch: Partial<Site>) => setSites((all) => all.map((s) => (s.key === key ? { ...s, ...patch } : s)));

  const score = useCallback(async (key: string, lng: number, lat: number, radius: number, type: string) => {
    patchSite(key, { status: 'loading', error: undefined });
    try {
      const result = await api.analyse({ lng, lat, radiusM: radius, businessTypeId: type });
      patchSite(key, { status: 'ready', result });
    } catch (e) {
      patchSite(key, { status: 'error', error: e instanceof ApiRequestError ? e.message : 'This point could not be scored.' });
    }
  }, []);

  const addSite = useCallback(
    (lng: number, lat: number) => {
      const { sites: current, typeId: type, radiusM: radius } = latest.current;
      if (!type) {
        setNotice('Choose a business type first.');
        return;
      }
      const letter = freeLetter(current);
      if (!letter) {
        setNotice(`You can keep ${MAX_PINS} pins at once. Remove one to add another.`);
        return;
      }
      setNotice(null);
      const key = `pin-${++counter.current}`;
      setSites((all) => [...all, { key, letter, lng, lat, radiusM: radius, typeId: type, status: 'loading' }]);
      setActiveKey(key);
      setTab('site');
      void score(key, lng, lat, radius, type);
    },
    [score],
  );

  async function loadDemo() {
    setDemo({ status: 'loading' });
    try {
      const res = await api.demoSites();
      if (!res.items.length) {
        setDemo({ status: 'error', message: 'No demo sites are stored yet. Run: pnpm --filter @where2open/api demo:seed' });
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
        message: added.length
          ? `Loaded ${added.length} demo candidates at 1 km. They are labelled "Demo candidate" and are not real listings.`
          : 'The demo sites are already on the map.',
      });
    } catch (e) {
      setDemo({ status: 'error', message: e instanceof ApiRequestError ? e.message : 'Could not load the demo sites.' });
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
    setSelectedIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : ids.length < MAX_COMPARE ? [...ids, id] : ids));
    setCompare({ status: 'idle' });
  }

  async function runCompare() {
    const ids = inPinOrder(sites, selectedIds).flatMap((s) => (s.result ? [s.result.id] : []));
    setCompare({ status: 'loading' });
    try {
      setCompare({ status: 'ready', data: await api.compare(ids) });
    } catch (e) {
      setCompare({ status: 'error', error: e instanceof ApiRequestError ? e.message : 'The comparison failed.' });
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
    <div className="flex h-screen flex-col">
      <header className="flex items-center justify-between border-b border-line bg-white px-4 py-2.5">
        <div>
          <h1 className="text-lg font-extrabold tracking-tight text-ink">Where2Open</h1>
          <p className="text-xs text-muted">Compare candidate sites in Phnom Penh with open data. Suitability, not a sales forecast.</p>
        </div>
        <div className="flex items-center gap-3">
          <p className="hidden text-xs text-muted xl:block">Map data © OpenStreetMap contributors (ODbL) · Population: WorldPop (CC BY 4.0)</p>
          <button type="button" onClick={() => setDataOpen(true)} className="whitespace-nowrap rounded-lg border border-line bg-white px-3 py-1.5 font-semibold text-brand hover:bg-brand-soft">
            Data and limitations
          </button>
        </div>
      </header>
      <DataPanel open={dataOpen} onClose={() => setDataOpen(false)} />

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <div className="relative h-[46vh] shrink-0 lg:h-auto lg:flex-1">
          <MapView businessType={type} layersOn={layersOn} pins={pins} onMapClick={addSite} onPinClick={(k) => { setActiveKey(k); setTab('site'); }} onStatus={setStatuses} fit={fit} />
          {notice && (
            <p role="status" className="absolute left-1/2 top-3 z-[1000] -translate-x-1/2 rounded-lg bg-ink px-4 py-2 text-white shadow-lg">
              {notice}
            </p>
          )}
        </div>

        <aside className="min-h-0 w-full overflow-y-auto border-t border-line bg-canvas p-3 lg:w-[440px] lg:border-l lg:border-t-0" aria-label="Controls and results">
          {typesState === 'loading' && <Spinner label="Connecting to the Where2Open server…" />}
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

              <nav aria-label="Results" className="sticky top-0 z-10 -mx-3 bg-canvas px-3 py-1">
                <div role="tablist" className="flex gap-1 rounded-xl bg-white p-1 shadow-sm">
                  {TABS.map((t) => (
                    <button
                      key={t.id}
                      role="tab"
                      id={`tab-${t.id}`}
                      aria-selected={tab === t.id}
                      aria-controls={`panel-${t.id}`}
                      type="button"
                      onClick={() => setTab(t.id)}
                      className={`flex-1 rounded-lg px-3 py-1.5 font-semibold ${tab === t.id ? 'bg-brand text-white' : 'text-ink-soft hover:bg-brand-soft'}`}
                    >
                      {t.label}
                      {t.id === 'compare' && selectedIds.length > 0 ? ` (${selectedIds.length})` : ''}
                    </button>
                  ))}
                </div>
              </nav>

              <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="space-y-3">
                {tab === 'site' && (
                  <>
                    {sites.length > 0 && (
                      <ul className="flex flex-wrap gap-2" aria-label="Your pins">
                        {sites.map((s) => (
                          <li key={s.key}>
                            <button
                              type="button"
                              onClick={() => setActiveKey(s.key)}
                              aria-pressed={s.key === activeKey}
                              className={`rounded-full border px-3 py-1 font-semibold ${s.key === activeKey ? 'border-brand bg-brand text-white' : 'border-line bg-white'}`}
                            >
                              Pin {s.letter}
                              {s.status === 'ready' && s.result ? ` · ${s.result.total ?? '–'}` : s.status === 'loading' ? ' · …' : ' · !'}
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
                      <EmptyState title="Nothing scored yet">
                        Click anywhere on the map to drop a pin. Where2Open will score that point with open data and show how it got there.
                      </EmptyState>
                    )}
                  </>
                )}
                {tab === 'compare' && <ComparePanel selected={selectedSites} state={compare} onCompare={() => void runCompare()} onFocus={(k) => { setActiveKey(k); setTab('site'); }} />}
                {tab === 'ask' && <AskPanel scope={askScope} />}
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
