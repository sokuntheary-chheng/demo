export const DATASET = {
  places: 'places',
  khans: 'khan_boundaries',
  roads: 'major_roads',
  streets: 'street_network',
  population: 'population_grid_2020',
  water: 'osm_water',
  sangkats: 'sangkat_boundaries',
} as const;

export type DatasetName = (typeof DATASET)[keyof typeof DATASET];

export interface DatasetInfo {
  id: string;
  name: string;
  sourceName: string;
  versionLabel: string | null;
  dataMode: string;
  licenseName: string | null;
  retrievedAt: Date;
  referenceYear: number | null;
  limitations: string | null;
  rowCount: number;
  metadata: Record<string, unknown>;
}

export interface Point {
  lng: number;
  lat: number;
}
