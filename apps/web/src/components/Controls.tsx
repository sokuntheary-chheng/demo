'use client';

import { useState } from 'react';
import { radiusNote } from '@where2open/scoring';
import { POP_STEPS } from '../lib/geo';
import { RADIUS_OPTIONS, RECOMMENDED_TEXT } from '../lib/radius';
import type { BusinessType } from '../lib/types';
import type { LayerName, LayerStatuses } from './MapView';
import { Section, Spinner } from './ui';

interface Props {
  types: BusinessType[];
  typeId: string;
  onType: (id: string) => void;
  radiusM: number;
  onRadius: (r: number) => void;
  layersOn: Record<LayerName, boolean>;
  onLayer: (name: LayerName, on: boolean) => void;
  statuses: LayerStatuses;
  onScoreCoords: (lng: number, lat: number) => void;
  busy: boolean;
  onLoadDemo: () => void;
  demo: { status: 'idle' | 'loading' | 'error'; message?: string };
}

const LAYER_TEXT: Record<LayerName, string> = {
  competitors: 'Competitors (cafés)',
  education: 'Universities and schools',
  khans: 'Khan boundaries',
  popgrid: 'Population grid (WorldPop)',
};

export default function Controls({ types, typeId, onType, radiusM, onRadius, layersOn, onLayer, statuses, onScoreCoords, busy, onLoadDemo, demo }: Props) {
  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');
  const [coordError, setCoordError] = useState<string | null>(null);
  const note = radiusNote(radiusM);

  function submitCoords(e: React.FormEvent) {
    e.preventDefault();
    const la = Number(lat);
    const lo = Number(lng);
    if (lat.trim() === '' || lng.trim() === '' || !Number.isFinite(la) || !Number.isFinite(lo) || Math.abs(la) > 90 || Math.abs(lo) > 180) {
      setCoordError('Enter a latitude between -90 and 90 and a longitude between -180 and 180.');
      return;
    }
    setCoordError(null);
    onScoreCoords(lo, la);
  }

  return (
    <div className="space-y-3">
      <Section title="1. What are you opening?">
        <label htmlFor="type" className="sr-only">Business type</label>
        <select id="type" value={typeId} onChange={(e) => onType(e.target.value)} className="w-full rounded-lg border border-line bg-white px-3 py-2">
          {types.map((t) => (
            <option key={t.id} value={t.id}>{t.name}</option>
          ))}
        </select>
        <p className="mt-2 text-xs text-muted">
          Preset weights are heuristics, not validated business models. More business types are added after the coffee-shop model is checked.
        </p>
        <div className="mt-3">
          <label htmlFor="radius" className="mb-1 block text-xs font-semibold text-ink-soft">Look around each point within</label>
          <select id="radius" value={radiusM} onChange={(e) => onRadius(Number(e.target.value))} className="w-full rounded-lg border border-line bg-white px-3 py-2">
            {RADIUS_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
          {note && (
            <p role="note" className="mt-1.5 rounded-md bg-amber-soft px-2 py-1.5 text-xs text-amber">{note.message}</p>
          )}
          <p className="mt-1 text-xs text-muted">{RECOMMENDED_TEXT}</p>
        </div>
      </Section>

      <Section title="2. Map layers">
        <ul className="space-y-1.5">
          {(Object.keys(LAYER_TEXT) as LayerName[]).map((name) => {
            const s = statuses[name];
            return (
              <li key={name}>
                <label className="flex cursor-pointer items-start gap-2">
                  <input type="checkbox" checked={layersOn[name]} onChange={(e) => onLayer(name, e.target.checked)} className="mt-1 h-4 w-4 accent-brand" />
                  <span>
                    {LAYER_TEXT[name]}
                    {layersOn[name] && s.state === 'loading' && <span className="ml-2"><Spinner label="Loading" /></span>}
                    {layersOn[name] && s.state === 'ready' && (
                      <span className="ml-2 text-xs text-muted">{s.count.toLocaleString('en-US')} shown{s.truncated ? ' (more here: zoom in)' : ''}</span>
                    )}
                  </span>
                </label>
                {layersOn[name] && s.state === 'error' && <p role="alert" className="ml-6 text-xs text-danger">{s.message}</p>}
                {layersOn[name] && s.state === 'zoom' && <p className="ml-6 text-xs text-muted">{s.message}</p>}
              </li>
            );
          })}
        </ul>
        {layersOn.popgrid && (
          <div className="mt-3" aria-label="Population legend">
            <p className="mb-1 text-xs font-semibold text-ink-soft">Residents per cell (about 220 m)</p>
            <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
              {POP_STEPS.map((s) => (
                <li key={s.label} className="flex items-center gap-1">
                  <span aria-hidden className="inline-block h-3 w-3 rounded-sm border border-line" style={{ background: s.color }} />
                  {s.label}
                </li>
              ))}
            </ul>
          </div>
        )}
      </Section>

      <Section title="3. Score a point">
        <p className="text-muted">Click the map to drop a pin and score it. Up to eight pins.</p>
        <button type="button" onClick={onLoadDemo} disabled={demo.status === 'loading'} className="mt-3 w-full rounded-lg border border-brand bg-white px-3 py-2 font-semibold text-brand hover:bg-brand-soft disabled:opacity-60">
          Load demo sites (3 candidates at 1 km)
        </button>
        {demo.status === 'loading' && <p className="mt-1"><Spinner label="Loading demo sites" /></p>}
        {demo.message && <p role={demo.status === 'error' ? 'alert' : 'status'} className={`mt-1 text-xs ${demo.status === 'error' ? 'text-danger' : 'text-muted'}`}>{demo.message}</p>}
        <form onSubmit={submitCoords} className="mt-3 grid grid-cols-2 gap-2" aria-label="Score coordinates">
          <div>
            <label htmlFor="lat" className="mb-1 block text-xs font-semibold text-ink-soft">Latitude</label>
            <input id="lat" inputMode="decimal" value={lat} onChange={(e) => setLat(e.target.value)} placeholder="11.5528" className="w-full rounded-lg border border-line px-3 py-2" />
          </div>
          <div>
            <label htmlFor="lng" className="mb-1 block text-xs font-semibold text-ink-soft">Longitude</label>
            <input id="lng" inputMode="decimal" value={lng} onChange={(e) => setLng(e.target.value)} placeholder="104.9255" className="w-full rounded-lg border border-line px-3 py-2" />
          </div>
          <button type="submit" disabled={busy} className="col-span-2 rounded-lg bg-brand px-3 py-2 font-semibold text-white hover:bg-brand-dark disabled:opacity-60">
            Score these coordinates
          </button>
          {coordError && <p role="alert" className="col-span-2 text-xs text-danger">{coordError}</p>}
        </form>
      </Section>
    </div>
  );
}
