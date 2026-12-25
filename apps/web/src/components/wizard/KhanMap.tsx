'use client';

import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef, useState } from 'react';
import { api } from '../../lib/api';
import { MIN_ZOOM, PHNOM_PENH_CENTER } from '../../lib/geo';

const OSM_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

interface Props {
  selected: ReadonlySet<string>;
  onToggle: (code: string) => void;
  label: string;
  failed: string;
}

/** District outlines that can be clicked. It mirrors the checkbox list, which stays the accessible way to choose. */
export default function KhanMap({ selected, onToggle, label, failed }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const layer = useRef<L.GeoJSON | null>(null);
  const latest = useRef({ selected, onToggle });
  latest.current = { selected, onToggle };
  const [error, setError] = useState(false);

  const style = (code: string): L.PathOptions =>
    latest.current.selected.has(code)
      ? { color: '#0E4F8A', weight: 3, fillColor: '#1B85D1', fillOpacity: 0.45 }
      : { color: '#64748b', weight: 1, fillColor: '#94a3b8', fillOpacity: 0.08 };

  const restyle = useRef(() => {
    layer.current?.setStyle((f) => style((f?.properties as { code: string }).code));
  }).current;

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const map = L.map(el, { center: PHNOM_PENH_CENTER, zoom: 11, minZoom: MIN_ZOOM, maxZoom: 16, scrollWheelZoom: false });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: OSM_ATTRIBUTION }).addTo(map);
    const controller = new AbortController();
    api
      .layer('khans', {}, controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        const shapes = L.geoJSON(data as unknown as GeoJSON.GeoJsonObject, {
          onEachFeature: (feature, shape) => {
            const { code, name } = feature.properties as { code: string; name: string };
            shape.bindTooltip(name, { sticky: true });
            shape.on('click', () => latest.current.onToggle(code));
          },
        }).addTo(map);
        layer.current = shapes;
        restyle();
        map.fitBounds(shapes.getBounds(), { animate: false });
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      });
    return () => {
      controller.abort();
      layer.current = null;
      map.stop();
      map.remove();
    };
  }, [restyle]);

  useEffect(restyle, [restyle, selected]);

  if (error) return <p className="text-xs text-muted">{failed}</p>;
  return <div ref={host} role="application" aria-label={label} className="isolate h-80 w-full rounded-lg border border-line" />;
}
