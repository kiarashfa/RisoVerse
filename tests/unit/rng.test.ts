import { describe, expect, it } from 'vitest';
import { hash2, noise1, rng, seeder, vnoise } from '@engine/rng';

describe('seeded randomness', () => {
  it('repeats exactly for the same seed', () => {
    const a = rng(42);
    const b = rng(42);
    const sa = Array.from({ length: 50 }, a);
    const sb = Array.from({ length: 50 }, b);
    expect(sa).toEqual(sb);
  });

  it('differs between seeds and stays in [0, 1)', () => {
    const a = Array.from({ length: 200 }, rng(1));
    const b = Array.from({ length: 200 }, rng(2));
    expect(a).not.toEqual(b);
    for (const v of [...a, ...b]) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it('spreads values roughly evenly', () => {
    const r = rng(7);
    const bins = new Array(10).fill(0);
    for (let i = 0; i < 10000; i++) bins[Math.floor(r() * 10)]++;
    for (const n of bins) expect(n).toBeGreaterThan(850);
  });

  it('hashes lattice points deterministically', () => {
    expect(hash2(3, 4, 5)).toBe(hash2(3, 4, 5));
    expect(hash2(3, 4, 5)).not.toBe(hash2(4, 3, 5));
  });

  it('value noise is continuous and bounded', () => {
    for (let x = 0; x < 5; x += 0.01) {
      const a = vnoise(x, 0.3, 9);
      const b = vnoise(x + 0.001, 0.3, 9);
      expect(Math.abs(a - b)).toBeLessThan(0.01);
      expect(a).toBeGreaterThanOrEqual(0);
      expect(a).toBeLessThanOrEqual(1);
    }
    expect(Math.abs(noise1(2.5, 3))).toBeLessThanOrEqual(1);
  });

  it('seeder yields a reproducible sequence', () => {
    const a = seeder(10);
    const b = seeder(10);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });
});
