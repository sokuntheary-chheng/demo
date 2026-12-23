/** The one list of search radii (metres) shared by the API, the web app and the tests. */
export const SUPPORTED_RADII_M = [50, 100, 300, 500, 1000, 1500, 2000, 3000, 5000, 10000] as const;

export type RadiusM = (typeof SUPPORTED_RADII_M)[number];

export const DEFAULT_RADIUS_M: RadiusM = 1000;

/** Radii that have a 0proto reference, so their scores are checked against 0proto's test vectors. */
export const PARITY_RADII_M: readonly number[] = [500, 1000, 2000];

export function isSupportedRadius(radius: number): radius is RadiusM {
  return (SUPPORTED_RADII_M as readonly number[]).includes(radius);
}

export function isParityRadius(radius: number): boolean {
  return PARITY_RADII_M.includes(radius);
}

export function radiusLabel(radius: number): string {
  return radius >= 1000 ? `${radius / 1000} km` : `${radius} m`;
}

export interface RadiusNote {
  code: string;
  message: string;
}

const BELOW_RESOLUTION: RadiusNote = {
  code: 'radius_below_resolution',
  message:
    'Below the population data resolution (WorldPop is about 100 m and this app’s grid cells are about 220 m): population and counts are very noisy.',
};

const NOTES: Readonly<Record<number, RadiusNote>> = {
  50: BELOW_RESOLUTION,
  100: BELOW_RESOLUTION,
  5000: {
    code: 'radius_wide_catchment',
    message: 'Larger than a typical walking or short-ride catchment; scores across the city become similar.',
  },
  10000: {
    code: 'radius_wide_catchment',
    message: 'Larger than a typical walking or short-ride catchment; scores across the city become similar.',
  },
};

/** An honest caution for radii outside the range where the score is most meaningful, or null. */
export function radiusNote(radius: number): RadiusNote | null {
  return NOTES[radius] ?? null;
}
