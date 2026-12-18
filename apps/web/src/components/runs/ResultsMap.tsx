'use client';

import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';
import { MIN_ZOOM, PHNOM_PENH_CENTER } from '../../lib/geo';

const OSM_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

export interface MapSite {
  key: string;
  rank: number;
  /** Shown in the pin instead of the rank, for example a letter. */
  text?: string;
  lng: number;
  lat: number;
  active: boolean;
}

export interface MapNearby {
  lng: number;
  lat: number;
  kind: 'competitor' | 'magnet';
  name: string | null;
}

interface Props {
  sites: MapSite[];
  existing: { lng: number; lat: number } | null;
  /** Where the 500 m and 1 km circles are drawn. */
  circleAt: { lng: number; lat: number } | null;
  nearby: MapNearby[];
  onPick: (key: string) => void;
  label: string;
  /** Changes when the list of sites changes, so the map zooms to fit them again. */
  fitKey: string;
}

function pinIcon(rank: number | string, active: boolean): L.DivIcon {
  return L.divIcon({
    className: '',
    html: `<div class="w2o-pin ${active ? 'w2o-pin-active' : ''}">${rank}</div>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
  });
}

/** Ranked pins, the owner's own location, the 500 m and 1 km circles and the places around the selected site. */
export default function ResultsMap({ sites, existing, circleAt, nearby, onPick, label, fitKey }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const pins = useRef<L.LayerGroup | null>(null);
  const overlay = useRef<L.LayerGroup | null>(null);
  const latest = useRef(onPick);
  latest.current = onPick;

  useEffect(() => {
    const el = host.current;
    if (!el || map.current) return;
    const m = L.map(el, { center: PHNOM_PENH_CENTER, zoom: 12, minZoom: MIN_ZOOM, maxZoom: 18 });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: OSM_ATTRIBUTION }).addTo(
      m,
    );
    pins.current = L.layerGroup().addTo(m);
    overlay.current = L.layerGroup().addTo(m);
    map.current = m;
    return () => {
      m.stop();
      m.remove();
      map.current = null;
      pins.current = null;
      overlay.current = null;
    };
  }, []);

  useEffect(() => {
    const layer = pins.current;
    if (!layer) return;
    layer.clearLayers();
    for (const s of sites) {
      L.marker([s.lat, s.lng], {
        icon: pinIcon(s.text ?? s.rank, s.active),
        zIndexOffset: s.active ? 1000 : 0,
        title: s.text ?? `#${s.rank}`,
      })
        .on('click', () => latest.current(s.key))
        .addTo(layer);
    }
    if (existing) {
      L.marker([existing.lat, existing.lng], {
        icon: L.divIcon({
          className: '',
          html: '<div class="w2o-pin w2o-pin-selected">★</div>',
          iconSize: [30, 30],
          iconAnchor: [15, 15],
        }),
        keyboard: false,
        zIndexOffset: 2000,
      }).addTo(layer);
    }
  }, [sites, existing]);

  useEffect(() => {
    const layer = overlay.current;
    if (!layer) return;
    layer.clearLayers();
    if (circleAt) {
      const at: L.LatLngExpression = [circleAt.lat, circleAt.lng];
      L.circle(at, {
        radius: 1000,
        color: '#2563eb',
        weight: 2,
        fill: false,
        dashArray: '6 6',
        interactive: false,
      }).addTo(layer);
      L.circle(at, { radius: 500, color: '#0d9488', weight: 2, fill: false, interactive: false }).addTo(layer);
    }
    for (const p of nearby) {
      const color = p.kind === 'competitor' ? '#b04535' : '#0d9488';
      const dot = L.circleMarker([p.lat, p.lng], {
        radius: 5,
        color,
        weight: 2,
        fillColor: color,
        fillOpacity: 0.6,
      }).addTo(layer);
      if (p.name) dot.bindTooltip(p.name);
    }
  }, [circleAt, nearby]);

  useEffect(() => {
    const m = map.current;
    if (!m) return;
    const points: L.LatLngTuple[] = sites.map((s) => [s.lat, s.lng]);
    if (existing) points.push([existing.lat, existing.lng]);
    if (points.length) m.fitBounds(L.latLngBounds(points), { padding: [40, 40], maxZoom: 15, animate: false });
    // refit only when the set of sites changes, not when one is selected
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey]);

  return (
    <div
      ref={host}
      role="application"
      aria-label={label}
      className="h-full min-h-72 w-full rounded-xl border border-line"
    />
  );
}
