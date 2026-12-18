export interface Scored {
  lng: number;
  lat: number;
  score: number;
}

const EARTH_RADIUS_M = 6_371_008.8;

export function distanceM(a: { lng: number; lat: number }, b: { lng: number; lat: number }): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * The best `count` candidates that are at least `minDistM` apart. Walks the list from the highest score down and
 * skips anything too close to a pick already made, so the top ten are ten different places, not one hot spot.
 * Ties keep their input order.
 */
export function selectSpaced<T extends Scored>(items: readonly T[], count: number, minDistM: number): T[] {
  const ordered = items.map((item, index) => ({ item, index })).sort((a, b) => b.item.score - a.item.score || a.index - b.index);
  const picked: T[] = [];
  for (const { item } of ordered) {
    if (picked.length >= count) break;
    if (picked.every((p) => distanceM(p, item) >= minDistM)) picked.push(item);
  }
  return picked;
}
