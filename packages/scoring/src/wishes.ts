import { FACTOR_KEYS, type FactorKey, type Weights } from './types.js';

/** What a person can tick as "what matters most" (D-70, P4). Each wish pushes up the weight of one scoring factor. */
export const WISH_KEYS = ['people', 'dense', 'busy', 'room', 'roads'] as const;
export type WishKey = (typeof WISH_KEYS)[number];

/** The factor each wish raises. Two wishes on the same factor do not stack. */
export const WISH_FACTOR: Readonly<Record<WishKey, FactorKey>> = Object.freeze({
  people: 'population',
  dense: 'population',
  busy: 'facilities',
  room: 'competition',
  roads: 'accessibility',
});

/** A ticked factor counts one and a half times as much as before; the weights are then scaled back to 100. */
export const WISH_BOOST = 1.5;

export function isWishKey(value: unknown): value is WishKey {
  return typeof value === 'string' && (WISH_KEYS as readonly string[]).includes(value);
}

/**
 * Raises the weights of the factors behind the ticked wishes and returns whole-number weights that sum to 100.
 * No ticks (or only unknown ones) gives the preset back unchanged. A factor the business type does not use (weight 0)
 * stays at 0. The same input always gives the same output; this runs on the server and in the browser preview.
 */
export function weightsFromWishes(base: Weights, wishes: readonly string[] | null | undefined): Weights {
  const ticked = new Set<FactorKey>();
  for (const wish of wishes ?? []) if (isWishKey(wish)) ticked.add(WISH_FACTOR[wish]);
  if (ticked.size === 0) return { ...base };

  const raw = FACTOR_KEYS.map((key) => (ticked.has(key) ? base[key] * WISH_BOOST : base[key]));
  const total = raw.reduce((a, b) => a + b, 0);
  if (total <= 0) return { ...base };

  const exact = raw.map((v) => (v * 100) / total);
  const whole = exact.map(Math.floor);
  let left = 100 - whole.reduce((a, b) => a + b, 0);
  const order = exact
    .map((v, i) => ({ i, fraction: v - Math.floor(v) }))
    .sort((a, b) => b.fraction - a.fraction || a.i - b.i);
  for (const { i } of order) {
    if (left <= 0) break;
    if (raw[i] > 0) {
      whole[i] += 1;
      left -= 1;
    }
  }
  return Object.fromEntries(FACTOR_KEYS.map((key, i) => [key, whole[i]])) as Weights;
}
