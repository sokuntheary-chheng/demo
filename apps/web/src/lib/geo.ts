export const PHNOM_PENH_CENTER: [number, number] = [11.5564, 104.9282];
export const MIN_ZOOM = 11;
export const POPGRID_MIN_ZOOM = 14;

export interface Viewport {
  west: number;
  south: number;
  east: number;
  north: number;
  zoom: number;
}

export function bboxParam(v: Viewport): string {
  const r = (n: number) => n.toFixed(5);
  return `${r(v.west)},${r(v.south)},${r(v.east)},${r(v.north)}`;
}

/** Residents per 0.002-degree cell, in five steps for the legend. */
export const POP_STEPS = [
  { min: 0, color: '#DBEAFE', key: 'p0' },
  { min: 10, color: '#93C5FD', key: 'p10' },
  { min: 40, color: '#3B82F6', key: 'p40' },
  { min: 100, color: '#1D4ED8', key: 'p100' },
  { min: 200, color: '#172554', key: 'p200' },
];

export function popColor(residents: number): string {
  let color = POP_STEPS[0].color;
  for (const step of POP_STEPS) if (residents >= step.min) color = step.color;
  return color;
}
