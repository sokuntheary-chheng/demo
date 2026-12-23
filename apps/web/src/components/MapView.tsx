'use client';

import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useTranslations } from 'next-intl';
import { useEffect, useRef } from 'react';
import { api, ApiRequestError } from '../lib/api';
import { bboxParam, MIN_ZOOM, PHNOM_PENH_CENTER, popColor, POPGRID_MIN_ZOOM, type Viewport } from '../lib/geo';
import { STREETS_LIMIT, STREETS_MIN_ZOOM, streetStyle } from '../lib/streets';
import type { BusinessType } from '../lib/types';

export type LayerName = 'competitors' | 'education' | 'khans' | 'popgrid' | 'streets';
export interface LayerStatus {
  state: 'off' | 'loading' | 'ready' | 'error' | 'zoom';
  count: number;
  truncated: boolean;
  message?: string;
}
export type LayerStatuses = Record<LayerName, LayerStatus>;

export interface Pin {
  key: string;
  letter: string;
  lng: number;
  lat: number;
  radiusM: number;
  status: 'loading' | 'ready' | 'error';
  active: boolean;
  selected: boolean;
}

interface Props {
  businessType: BusinessType | undefined;
  layersOn: Record<LayerName, boolean>;
  pins: Pin[];
  onMapClick: (lng: number, lat: number) => void;
  onPinClick: (key: string) => void;
  onStatus: (statuses: LayerStatuses) => void;
  /** Bumping `id` moves the map to show these [lat, lng] points. */
  fit?: { id: number; points: Array<[number, number]> } | null;
}

const OSM_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
const WORLDPOP_ATTRIBUTION = 'Population: <a href="https://www.worldpop.org">WorldPop</a> (CC BY 4.0)';
const EDUCATION = 'university,school';

const OFF: LayerStatus = { state: 'off', count: 0, truncated: false };

function viewportOf(map: L.Map): Viewport {
  const b = map.getBounds();
  return { west: b.getWest(), south: b.getSouth(), east: b.getEast(), north: b.getNorth(), zoom: map.getZoom() };
}

function pinIcon(p: Pin): L.DivIcon {
  const text = p.status === 'loading' ? '…' : p.status === 'error' ? '!' : p.letter;
  const cls = [
    'w2o-pin',
    p.active ? 'w2o-pin-active' : '',
    p.selected ? 'w2o-pin-selected' : '',
    p.status === 'error' ? 'w2o-pin-error' : '',
  ].join(' ');
  return L.divIcon({
    className: '',
    html: `<span class="${cls}">${text}</span>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
  });
}

export default function MapView({ businessType, layersOn, pins, onMapClick, onPinClick, onStatus, fit }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const dataLayers = useRef<Partial<Record<LayerName, L.Layer>>>({});
  const aborts = useRef<Partial<Record<LayerName, AbortController>>>({});
  const statuses = useRef<LayerStatuses>({ competitors: OFF, education: OFF, khans: OFF, popgrid: OFF, streets: OFF });
  const pinLayer = useRef<L.LayerGroup | null>(null);
  const radiusLayer = useRef<L.Circle | null>(null);
  const viewportTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const viewport = useRef<Viewport | null>(null);
  const t = useTranslations('Map');
  const latest = useRef({ businessType, layersOn, onMapClick, onPinClick, onStatus, t });
  latest.current = { businessType, layersOn, onMapClick, onPinClick, onStatus, t };

  function setStatus(name: LayerName, status: LayerStatus) {
    statuses.current = { ...statuses.current, [name]: status };
    latest.current.onStatus(statuses.current);
  }

  function clearLayer(name: LayerName) {
    aborts.current[name]?.abort();
    const layer = dataLayers.current[name];
    if (layer) mapRef.current?.removeLayer(layer);
    delete dataLayers.current[name];
  }

  function refreshLayers() {
    const map = mapRef.current;
    if (!map || !viewport.current) return;
    const v = viewport.current;
    const { layersOn: on, businessType: type } = latest.current;

    const load = (
      name: LayerName,
      enabled: boolean,
      build: (signal: AbortSignal) => Promise<L.Layer & { meta?: unknown }>,
      gate?: string,
    ) => {
      if (!enabled) {
        clearLayer(name);
        setStatus(name, OFF);
        return;
      }
      if (gate) {
        clearLayer(name);
        setStatus(name, { state: 'zoom', count: 0, truncated: false, message: gate });
        return;
      }
      aborts.current[name]?.abort();
      const controller = new AbortController();
      aborts.current[name] = controller;
      setStatus(name, { ...statuses.current[name], state: 'loading' });
      build(controller.signal)
        .then((layer) => {
          if (controller.signal.aborted) return;
          const old = dataLayers.current[name];
          if (old) map.removeLayer(old);
          layer.addTo(map);
          dataLayers.current[name] = layer;
          const meta = (layer as { meta?: { count: number; truncated: boolean } }).meta ?? {
            count: 0,
            truncated: false,
          };
          setStatus(name, { state: 'ready', count: meta.count, truncated: meta.truncated, message: undefined });
        })
        .catch((e: unknown) => {
          if (controller.signal.aborted) return;
          setStatus(name, {
            state: 'error',
            count: 0,
            truncated: false,
            message: e instanceof ApiRequestError ? e.message : latest.current.t('layerFailed'),
          });
        });
    };

    const bbox = bboxParam(v);
    const points = (color: string) => (data: GeoJSON.FeatureCollection) =>
      L.geoJSON(data, {
        pointToLayer: (_f, latlng) =>
          L.circleMarker(latlng, {
            radius: 4,
            color: '#fff',
            weight: 1,
            fillColor: color,
            fillOpacity: 0.9,
            interactive: false,
          }),
      });

    load('competitors', on.competitors && !!type, async (signal) => {
      const r = await api.layer('competitors', { bbox, businessType: type!.id, limit: 2000 }, signal);
      return Object.assign(points('#C25949')(r), { meta: r.meta });
    });
    load('education', on.education, async (signal) => {
      const r = await api.layer('pois', { bbox, subcategories: EDUCATION, limit: 2000 }, signal);
      return Object.assign(points('#0D9488')(r), { meta: r.meta });
    });
    load('khans', on.khans, async (signal) => {
      if (dataLayers.current.khans) return dataLayers.current.khans as L.Layer & { meta?: unknown };
      const r = await api.layer('khans', {}, signal);
      return Object.assign(
        L.geoJSON(r, {
          style: { color: '#172554', weight: 1.5, dashArray: '5 4', fill: false, interactive: false } as L.PathOptions,
        }),
        { meta: r.meta },
      );
    });
    load(
      'popgrid',
      on.popgrid,
      async (signal) => {
        const r = await api.layer('popgrid', { bbox, limit: 5000 }, signal);
        const layer = L.geoJSON(r, {
          renderer: L.canvas(),
          style: (f) =>
            ({
              stroke: false,
              fillColor: popColor((f?.properties as { residents: number }).residents),
              fillOpacity: 0.55,
              interactive: false,
            }) as L.PathOptions,
        } as L.GeoJSONOptions);
        return Object.assign(layer, { meta: r.meta });
      },
      v.zoom < POPGRID_MIN_ZOOM ? latest.current.t('zoomForPopgrid', { zoom: POPGRID_MIN_ZOOM }) : undefined,
    );
    load(
      'streets',
      on.streets,
      async (signal) => {
        const r = await api.layer('streets', { bbox, limit: STREETS_LIMIT }, signal);
        const layer = L.geoJSON(r, {
          renderer: L.canvas(),
          style: (f) => ({ ...streetStyle((f?.properties as { roadType?: string } | null)?.roadType), interactive: false }),
        } as L.GeoJSONOptions);
        return Object.assign(layer, { meta: r.meta });
      },
      v.zoom < STREETS_MIN_ZOOM ? latest.current.t('zoomForStreets', { zoom: STREETS_MIN_ZOOM }) : undefined,
    );
  }

  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;
    const map = L.map(el, { center: PHNOM_PENH_CENTER, zoom: 12, minZoom: MIN_ZOOM, maxZoom: 18, zoomControl: true });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: OSM_ATTRIBUTION }).addTo(
      map,
    );
    pinLayer.current = L.layerGroup().addTo(map);
    map.on('click', (e: L.LeafletMouseEvent) => latest.current.onMapClick(e.latlng.lng, e.latlng.lat));
    map.on('moveend', () => {
      clearTimeout(viewportTimer.current);
      viewportTimer.current = setTimeout(() => {
        viewport.current = viewportOf(map);
        refreshLayers();
      }, 300);
    });
    mapRef.current = map;
    viewport.current = viewportOf(map);
    refreshLayers();
    return () => {
      clearTimeout(viewportTimer.current);
      Object.values(aborts.current).forEach((a) => a?.abort());
      map.off();
      map.stop();
      map.remove();
      mapRef.current = null;
      dataLayers.current = {};
    };
    // The map is created once; layer refreshes read the latest props from a ref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    refreshLayers();
    const map = mapRef.current;
    if (!map) return;
    map.attributionControl.removeAttribution(WORLDPOP_ATTRIBUTION);
    if (layersOn.popgrid) map.attributionControl.addAttribution(WORLDPOP_ATTRIBUTION);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layersOn.competitors, layersOn.education, layersOn.khans, layersOn.popgrid, layersOn.streets, businessType?.id]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !fit || fit.points.length === 0) return;
    map.fitBounds(L.latLngBounds(fit.points), { padding: [70, 70], maxZoom: 14, animate: false });
    // Only a new fit id moves the map; the points are read from the same render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fit?.id]);

  useEffect(() => {
    const group = pinLayer.current;
    const map = mapRef.current;
    if (!group || !map) return;
    group.clearLayers();
    radiusLayer.current?.remove();
    radiusLayer.current = null;
    for (const p of pins) {
      const marker = L.marker([p.lat, p.lng], {
        icon: pinIcon(p),
        title: latest.current.t('pin', { letter: p.letter }),
        keyboard: true,
      });
      marker.on('click', () => latest.current.onPinClick(p.key));
      marker.addTo(group);
      if (p.active) {
        radiusLayer.current = L.circle([p.lat, p.lng], {
          radius: p.radiusM,
          color: '#2563EB',
          weight: 1.5,
          fillColor: '#2563EB',
          fillOpacity: 0.07,
          interactive: false,
        }).addTo(map);
      }
    }
  }, [pins]);

  return (
    <div
      ref={containerRef}
      className="h-full w-full"
      role="application"
      aria-label="Map of Phnom Penh. Click to score a point."
    />
  );
}
