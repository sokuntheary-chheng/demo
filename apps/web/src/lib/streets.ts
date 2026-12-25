/** Small streets are a display-only layer (D-71): they are drawn from this zoom level so the map stays light. */
export const STREETS_MIN_ZOOM = 15;
export const STREETS_LIMIT = 3000;

export interface StreetStyle {
  color: string;
  weight: number;
  opacity: number;
  dashArray?: string;
}

const STYLES: Record<string, StreetStyle> = {
  residential: { color: '#64748b', weight: 2, opacity: 0.75 },
  unclassified: { color: '#64748b', weight: 2, opacity: 0.75 },
  living_street: { color: '#0d9488', weight: 2, opacity: 0.8 },
  pedestrian: { color: '#0d9488', weight: 2, opacity: 0.8, dashArray: '4 4' },
  service: { color: '#94a3b8', weight: 1, opacity: 0.7 },
};

const FALLBACK: StreetStyle = { color: '#94a3b8', weight: 1, opacity: 0.6 };

export function streetStyle(roadType: string | undefined): StreetStyle {
  return (roadType && STYLES[roadType]) || FALLBACK;
}

export function streetsVisible(zoom: number): boolean {
  return zoom >= STREETS_MIN_ZOOM;
}

export type StreetsStatus =
  | { state: 'off' | 'zoom' | 'loading' | 'error' }
  | { state: 'ready'; count: number; truncated: boolean };
