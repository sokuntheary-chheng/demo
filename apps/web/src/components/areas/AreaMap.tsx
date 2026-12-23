'use client';

import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';
import { api } from '../../lib/api';
import { bboxParam, MIN_ZOOM, PHNOM_PENH_CENTER, popColor, POPGRID_MIN_ZOOM } from '../../lib/geo';
import type { LayerCollection } from '../../lib/types';

export const AREA_COLORS = ['#EFF6FF', '#BFDBFE', '#60A5FA', '#2563EB', '#1E3A8A'];
export const NO_VALUE_COLOR = '#E5E7EB';

const OSM_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
const WORLDPOP_ATTRIBUTION = 'Population: <a href="https://www.worldpop.org">WorldPop</a> (CC BY 4.0)';

export interface AreaFeatureProps {
  pcode: string;
  name: string;
  khanCode: string;
}

interface Props {
  collection: LayerCollection | undefined;
  colorOf: (props: AreaFeatureProps) => string;
  dimmed: (props: AreaFeatureProps) => boolean;
  selected: (props: AreaFeatureProps) => boolean;
  labelOf: (props: AreaFeatureProps) => string;
  onSelect: (props: AreaFeatureProps) => void;
  showPopulation: boolean;
  onZoom: (zoom: number) => void;
  label: string;
}

export default function AreaMap({ collection, colorOf, dimmed, selected, labelOf, onSelect, showPopulation, onZoom, label }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const areaLayer = useRef<L.GeoJSON | null>(null);
  const popLayer = useRef<L.GeoJSON | null>(null);
  const popAbort = useRef<AbortController | null>(null);
  const popTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latest = useRef({ colorOf, dimmed, selected, labelOf, onSelect, onZoom, showPopulation });
  latest.current = { colorOf, dimmed, selected, labelOf, onSelect, onZoom, showPopulation };

  function refreshPopulation() {
    const map = mapRef.current;
    if (!map) return;
    popAbort.current?.abort();
    if (popLayer.current) {
      popLayer.current.remove();
      popLayer.current = null;
    }
    map.attributionControl.removeAttribution(WORLDPOP_ATTRIBUTION);
    if (!latest.current.showPopulation || map.getZoom() < POPGRID_MIN_ZOOM) return;
    const b = map.getBounds();
    const bbox = bboxParam({ west: b.getWest(), south: b.getSouth(), east: b.getEast(), north: b.getNorth(), zoom: map.getZoom() });
    const controller = new AbortController();
    popAbort.current = controller;
    api
      .layer('popgrid', { bbox, limit: 5000 }, controller.signal)
      .then((data) => {
        if (controller.signal.aborted || !mapRef.current) return;
        popLayer.current = L.geoJSON(data as unknown as GeoJSON.GeoJsonObject, {
          renderer: L.canvas(),
          style: (f) => ({ stroke: false, fillColor: popColor((f?.properties as { residents: number }).residents), fillOpacity: 0.55, interactive: false }) as L.PathOptions,
        } as L.GeoJSONOptions).addTo(mapRef.current);
        popLayer.current.bringToBack();
        mapRef.current.attributionControl.addAttribution(WORLDPOP_ATTRIBUTION);
      })
      .catch(() => undefined);
  }

  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;
    const map = L.map(el, { center: PHNOM_PENH_CENTER, zoom: 11, minZoom: MIN_ZOOM, maxZoom: 18, zoomControl: true });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: OSM_ATTRIBUTION }).addTo(map);
    map.on('zoomend', () => latest.current.onZoom(map.getZoom()));
    map.on('moveend', () => {
      clearTimeout(popTimer.current);
      popTimer.current = setTimeout(refreshPopulation, 300);
    });
    mapRef.current = map;
    latest.current.onZoom(map.getZoom());
    return () => {
      clearTimeout(popTimer.current);
      popAbort.current?.abort();
      map.off();
      map.stop();
      map.remove();
      mapRef.current = null;
      areaLayer.current = null;
      popLayer.current = null;
    };
    // The map is created once; layers read the latest props from a ref.
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !collection) return;
    areaLayer.current?.remove();
    const style = (f?: GeoJSON.Feature): L.PathOptions => {
      const p = f?.properties as AreaFeatureProps;
      const isSelected = latest.current.selected(p);
      return {
        fillColor: latest.current.colorOf(p),
        fillOpacity: latest.current.dimmed(p) ? 0.12 : 0.75,
        color: isSelected ? '#111827' : '#475569',
        weight: isSelected ? 3 : 1,
        opacity: latest.current.dimmed(p) ? 0.4 : 1,
      };
    };
    const layer = L.geoJSON(collection as unknown as GeoJSON.GeoJsonObject, {
      style,
      onEachFeature: (feature, l) => {
        const p = feature.properties as AreaFeatureProps;
        l.bindTooltip(() => latest.current.labelOf(p), { sticky: true });
        l.on('click', () => latest.current.onSelect(p));
      },
    }).addTo(map);
    areaLayer.current = layer;
    layer.bringToFront();
  }, [collection]);

  useEffect(() => {
    areaLayer.current?.eachLayer((l) => {
      const path = l as L.Path & { feature?: GeoJSON.Feature };
      const p = path.feature?.properties as AreaFeatureProps | undefined;
      if (!p) return;
      const isDim = latest.current.dimmed(p);
      const isSel = latest.current.selected(p);
      path.setStyle({
        fillColor: latest.current.colorOf(p),
        fillOpacity: isDim ? 0.12 : 0.75,
        color: isSel ? '#111827' : '#475569',
        weight: isSel ? 3 : 1,
        opacity: isDim ? 0.4 : 1,
      });
      if (isSel) path.bringToFront();
    });
  }, [colorOf, dimmed, selected]);

  useEffect(() => {
    refreshPopulation();
  }, [showPopulation]);

  return <div ref={containerRef} role="region" aria-label={label} className="h-[420px] w-full rounded-xl border border-line md:h-[560px]" />;
}
