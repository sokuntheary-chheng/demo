'use client';

import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';
import { MIN_ZOOM, PHNOM_PENH_CENTER } from '../../lib/geo';

const OSM_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

interface Props {
  value: { lng: number; lat: number } | null;
  onPick: (lng: number, lat: number) => void;
  label: string;
}

/** A small map where one click places the marker. The coordinate fields next to it stay the source of truth. */
export default function LocationPicker({ value, onPick, label }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const marker = useRef<L.Marker | null>(null);
  const latest = useRef(onPick);
  latest.current = onPick;

  useEffect(() => {
    const el = host.current;
    if (!el || map.current) return;
    const m = L.map(el, { center: PHNOM_PENH_CENTER, zoom: 12, minZoom: MIN_ZOOM, maxZoom: 18 });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: OSM_ATTRIBUTION }).addTo(
      m,
    );
    m.on('click', (e: L.LeafletMouseEvent) => latest.current(e.latlng.lng, e.latlng.lat));
    map.current = m;
    return () => {
      m.stop();
      m.remove();
      map.current = null;
      marker.current = null;
    };
  }, []);

  useEffect(() => {
    const m = map.current;
    if (!m) return;
    if (!value) {
      marker.current?.remove();
      marker.current = null;
      return;
    }
    const at: L.LatLngExpression = [value.lat, value.lng];
    if (marker.current) marker.current.setLatLng(at);
    else {
      marker.current = L.marker(at, {
        icon: L.divIcon({
          className: '',
          html: '<div class="w2o-pin w2o-pin-active">★</div>',
          iconSize: [30, 30],
          iconAnchor: [15, 15],
        }),
        keyboard: false,
      }).addTo(m);
    }
    if (!m.getBounds().contains(at)) m.panTo(at, { animate: false });
  }, [value]);

  return <div ref={host} role="application" aria-label={label} className="h-72 w-full rounded-lg border border-line" />;
}
