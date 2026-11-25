/**
 * Seeded randomness. Every mark on the sheet derives from these functions, so the same
 * seed always prints the same picture.
 */

export type Rng = () => number;

/** Mulberry32: a tiny, fast 32-bit generator with good spread for drawing work. */
export function rng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Stateless hash of an integer lattice point to [0, 1). */
export function hash2(x: number, y: number, seed: number): number {
  let h =
    (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 1442695041)) |
    0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Smooth value noise in [0, 1]. */
export function vnoise(x: number, y: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi, seed);
  const b = hash2(xi + 1, yi, seed);
  const c = hash2(xi, yi + 1, seed);
  const d = hash2(xi + 1, yi + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/** One-dimensional noise in [-1, 1], used for line tremor along arc length. */
export const noise1 = (t: number, seed: number): number => vnoise(t, 0.37, seed) * 2 - 1;

/** Integer seed sequence: each call yields the next derived seed. */
export function seeder(base: number): () => number {
  let n = 0;
  return () => (Math.imul(base | 0, 7919) + Math.imul(++n, 104729)) | 0;
}

/** Picks an element with a generator. */
export function pick<T>(r: Rng, items: readonly T[]): T {
  const item = items[Math.floor(r() * items.length)];
  if (item === undefined) throw new Error('pick(): empty list');
  return item;
}
