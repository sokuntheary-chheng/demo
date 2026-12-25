'use client';

import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';
import { api } from '../../lib/api';
import { MIN_ZOOM, PHNOM_PENH_CENTER, bboxParam } from '../../lib/geo';
import { STREETS_LIMIT, streetStyle, streetsVisible, type StreetsStatus } from '../../lib/streets';

const OSM_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

export interface MapSite {
  key: string;
  rank: number;
  /** Shown in the pin instead of the rank, for example a letter. */
  text?: string;
  lng: number;
  lat: number;
  active: boolean;
  /** Colours the pin by how strong the score is. */
  tone?: 'strong' | 'good' | 'fair' | 'weak' | 'none';
}

export interface MapFocus {
  /** Changes each time the map should move, even to the same place. */
  key: number;
  /** South-west and north-east corners as [lat, lng]. */
  bounds?: [[number, number], [number, number]];
  point?: { lng: number; lat: number };
  zoom?: number;
  /** Go back to showing all the listed sites. */
  reset?: boolean;
}

export interface MapSearchPoint {
  lng: number;
  lat: number;
  label: string;
}

export interface MapNearby {
  lng: number;
  lat: number;
  kind: 'competitor' | 'magnet';
  name: string | null;
}

export interface MapSquare {
  key: number;
  lng: number;
  lat: number;
  tone: 'strong' | 'good' | 'fair' | 'weak';
}

interface Props {
  /** Every scored area, drawn as a coloured 250 m square. */
  squares?: MapSquare[];
  selectedSquare?: number | null;
  onPickSquare?: (key: number) => void;
  sites: MapSite[];
  existing: { lng: number; lat: number } | null;
  /** Where the circles are drawn. */
  circleAt: { lng: number; lat: number } | null;
  nearby: MapNearby[];
  onPick: (key: string) => void;
  label: string;
  /** Changes when the list of sites changes, so the map zooms to fit them again. */
  fitKey: string;
  /** The radius the scores were calculated with. Its circle is drawn solid; the others are dashed guides. */
  scoringRadiusM?: number | null;
  show500?: boolean;
  show1k?: boolean;
  showCompetitors?: boolean;
  showMagnets?: boolean;
  focus?: MapFocus | null;
  /** A khan boundary drawn as a dashed outline. */
  outline?: GeoJSON.Feature | null;
  searchPoint?: MapSearchPoint | null;
  /** Small streets from the open street layer, drawn from zoom 15. Display only: they never change a score. */
  showStreets?: boolean;
  onStreetsStatus?: (status: StreetsStatus) => void;
}

const GUIDE_COLOR = '#64748b';
const SCORING_COLOR = '#2563eb';
const SQUARE_COLOR = { strong: '#0f766e', good: '#2563eb', fair: '#92610f', weak: '#b04535' };
const HALF_CELL_M = 126.5;
const M_PER_DEGREE = 111_320;

function squareBounds(at: { lng: number; lat: number }): L.LatLngBoundsExpression {
  const lat = HALF_CELL_M / M_PER_DEGREE;
  const lng = HALF_CELL_M / (M_PER_DEGREE * Math.cos((at.lat * Math.PI) / 180));
  return [[at.lat - lat, at.lng - lng], [at.lat + lat, at.lng + lng]];
}

function pinIcon(rank: number | string, active: boolean, tone: MapSite['tone']): L.DivIcon {
  const toned = tone ? `w2o-pin-${tone}` : '';
  return L.divIcon({
    className: '',
    html: `<div class="w2o-pin ${toned} ${active ? (tone ? 'w2o-pin-focus' : 'w2o-pin-active') : ''}">${rank}</div>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
  });
}

/** Ranked pins, the owner's own location, the distance circles and the places around the selected site. */
export default function ResultsMap({
  squares,
  selectedSquare = null,
  onPickSquare,
  sites,
  existing,
  circleAt,
  nearby,
  onPick,
  label,
  fitKey,
  scoringRadiusM = null,
  show500 = true,
  show1k = true,
  showCompetitors = true,
  showMagnets = true,
  focus = null,
  outline = null,
  searchPoint = null,
  showStreets = false,
  onStreetsStatus,
}: Props) {
  const host = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const pins = useRef<L.LayerGroup | null>(null);
  const overlay = useRef<L.LayerGroup | null>(null);
  const extra = useRef<L.LayerGroup | null>(null);
  const latest = useRef(onPick);
  const latestSquare = useRef(onPickSquare);
  const grid = useRef<L.LayerGroup | null>(null);
  const picked = useRef<L.LayerGroup | null>(null);
  const streetsStatus = useRef(onStreetsStatus);
  const fitNow = useRef<() => void>(() => {});
  const fitted = useRef(false);
  latest.current = onPick;
  latestSquare.current = onPickSquare;
  streetsStatus.current = onStreetsStatus;

  useEffect(() => {
    const el = host.current;
    if (!el || map.current) return;
    const m = L.map(el, { center: PHNOM_PENH_CENTER, zoom: 12, minZoom: MIN_ZOOM, maxZoom: 18 });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: OSM_ATTRIBUTION }).addTo(
      m,
    );
    m.createPane('scores').style.zIndex = '350';
    const streets = m.createPane('streets');
    streets.style.zIndex = '360';
    streets.style.pointerEvents = 'none';
    grid.current = L.layerGroup().addTo(m);
    picked.current = L.layerGroup().addTo(m);
    pins.current = L.layerGroup().addTo(m);
    overlay.current = L.layerGroup().addTo(m);
    extra.current = L.layerGroup().addTo(m);
    map.current = m;
    const observer = new ResizeObserver(() => {
      m.invalidateSize();
      if (!fitted.current && el.clientWidth > 0 && el.clientHeight > 0) {
        fitted.current = true;
        fitNow.current();
      }
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
      m.stop();
      m.remove();
      map.current = null;
      pins.current = null;
      grid.current = null;
      picked.current = null;
      overlay.current = null;
      extra.current = null;
    };
  }, []);

  useEffect(() => {
    const layer = grid.current;
    if (!layer) return;
    layer.clearLayers();
    if (!squares?.length) return;
    const renderer = L.canvas({ pane: 'scores' });
    for (const s of squares) {
      L.rectangle(squareBounds(s), { renderer, pane: 'scores', stroke: false, fillColor: SQUARE_COLOR[s.tone], fillOpacity: 0.45 })
        .on('click', () => latestSquare.current?.(s.key))
        .addTo(layer);
    }
    return () => {
      renderer.remove();
    };
  }, [squares]);

  useEffect(() => {
    const layer = picked.current;
    if (!layer) return;
    layer.clearLayers();
    const s = squares?.find((q) => q.key === selectedSquare);
    if (s) L.rectangle(squareBounds(s), { color: '#111827', weight: 2.5, fill: false, interactive: false }).addTo(layer);
  }, [squares, selectedSquare]);

  useEffect(() => {
    const layer = pins.current;
    if (!layer) return;
    layer.clearLayers();
    for (const s of sites) {
      L.marker([s.lat, s.lng], {
        icon: pinIcon(s.text ?? s.rank, s.active, s.tone),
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
      const radii = new Set<number>();
      if (show1k) radii.add(1000);
      if (show500) radii.add(500);
      if (scoringRadiusM) radii.add(scoringRadiusM);
      for (const radius of [...radii].sort((a, b) => b - a)) {
        const scoring = radius === scoringRadiusM;
        L.circle(at, {
          radius,
          color: scoring ? SCORING_COLOR : GUIDE_COLOR,
          weight: scoring ? 3 : 1.5,
          dashArray: scoring ? undefined : '6 6',
          fill: false,
          interactive: false,
        }).addTo(layer);
      }
    }
    for (const p of nearby) {
      if (p.kind === 'competitor' ? !showCompetitors : !showMagnets) continue;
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
  }, [circleAt, nearby, scoringRadiusM, show500, show1k, showCompetitors, showMagnets]);

  useEffect(() => {
    const layer = extra.current;
    if (!layer) return;
    layer.clearLayers();
    if (outline) {
      L.geoJSON(outline, {
        style: { color: '#7c3aed', weight: 2.5, dashArray: '2 6', fill: false, interactive: false },
      }).addTo(layer);
    }
    if (searchPoint) {
      L.marker([searchPoint.lat, searchPoint.lng], {
        icon: L.divIcon({
          className: '',
          html: '<div class="w2o-pin w2o-pin-search">◎</div>',
          iconSize: [30, 30],
          iconAnchor: [15, 15],
        }),
        keyboard: false,
        zIndexOffset: 3000,
      })
        .bindTooltip(searchPoint.label, { permanent: true, direction: 'top', offset: [0, -14] })
        .addTo(layer);
    }
  }, [outline, searchPoint]);

  useEffect(() => {
    const m = map.current;
    const report = (status: StreetsStatus) => streetsStatus.current?.(status);
    if (!m || !showStreets) {
      report({ state: 'off' });
      return;
    }
    let layer: L.GeoJSON | null = null;
    let controller: AbortController | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const dropLayer = () => {
      if (layer) m.removeLayer(layer);
      layer = null;
    };
    const load = () => {
      controller?.abort();
      if (!streetsVisible(m.getZoom())) {
        dropLayer();
        report({ state: 'zoom' });
        return;
      }
      const own = new AbortController();
      controller = own;
      report({ state: 'loading' });
      const b = m.getBounds();
      const bbox = bboxParam({ west: b.getWest(), south: b.getSouth(), east: b.getEast(), north: b.getNorth(), zoom: m.getZoom() });
      api
        .layer('streets', { bbox, limit: STREETS_LIMIT }, own.signal)
        .then((data) => {
          if (own.signal.aborted) return;
          dropLayer();
          layer = L.geoJSON(data, {
            renderer: L.canvas({ pane: 'streets' }),
            style: (f) => ({ ...streetStyle((f?.properties as { roadType?: string } | null)?.roadType), interactive: false }),
          } as L.GeoJSONOptions).addTo(m);
          report({ state: 'ready', count: data.meta.count, truncated: data.meta.truncated });
        })
        .catch(() => {
          if (!own.signal.aborted) report({ state: 'error' });
        });
    };
    const onMove = () => {
      clearTimeout(timer);
      timer = setTimeout(load, 300);
    };
    m.on('moveend resize', onMove);
    load();
    return () => {
      clearTimeout(timer);
      controller?.abort();
      m.off('moveend resize', onMove);
      dropLayer();
    };
  }, [showStreets]);

  useEffect(() => {
    const m = map.current;
    if (!m || !focus) return;
    if (focus.reset) fitNow.current();
    else if (focus.bounds) m.fitBounds(focus.bounds, { padding: [30, 30], maxZoom: 16 });
    else if (focus.point) m.setView([focus.point.lat, focus.point.lng], focus.zoom ?? 17);
    // move only when a new request arrives
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus?.key]);

  useEffect(() => {
    const m = map.current;
    const el = host.current;
    if (!m || !el) return;
    fitNow.current = () => {
      const points: L.LatLngTuple[] = sites.map((s) => [s.lat, s.lng]);
      if (existing) points.push([existing.lat, existing.lng]);
      if (points.length) m.fitBounds(L.latLngBounds(points), { padding: [40, 40], maxZoom: 15, animate: false });
    };
    if (el.clientWidth > 0 && el.clientHeight > 0) {
      fitted.current = true;
      fitNow.current();
    } else {
      fitted.current = false;
    }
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
