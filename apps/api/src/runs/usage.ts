import { DATASET } from '../spatial/datasets.js';

/** What each dataset is used for, stored with every analysis so its provenance reads in plain words. */
export const USAGE: Record<string, string> = {
  [DATASET.places]: 'Competitors, customer-magnet places, facilities and bus stops',
  [DATASET.population]: 'Residents within the radius (area-weighted) and city reference sample',
  [DATASET.roads]: 'Nearest major road and road length within the radius',
  [DATASET.khans]: 'Service-area bounds and khan lookup',
};
