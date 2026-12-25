import type { Area } from './areaCells';
import type { FactorKey } from './types';

/** The measured number behind one factor of a stored result. For accessibility it is the distance to a major road. */
export function rawFigure(key: FactorKey, raw: unknown): number | null {
  const value = key === 'accessibility' ? (raw as { roadM: number | null } | null)?.roadM : raw;
  return typeof value === 'number' ? value : null;
}

/** The same numbers as stored for a scored area. */
export function areaFigure(key: FactorKey, area: Area): number | null {
  const figures: Record<FactorKey, number | null> = {
    population: area.residents,
    target: area.magnets,
    competition: area.competitors,
    accessibility: area.roadDistanceM,
    facilities: area.commercialPlaces,
  };
  return figures[key];
}
