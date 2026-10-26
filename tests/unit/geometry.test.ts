import { describe, expect, it } from 'vitest';
import { area, bounds, ellipsePoints, hull, resample } from '@engine/geom';
import { Iso, Z_SCALE } from '@engine/iso/iso';
import { strokeOutline, wobble } from '@engine/line/stroke';
import { easeInOutCubic, roman, smoothstep } from '@engine/math';

describe('geometry', () => {
  it('convex hull drops interior points', () => {
    const h = hull([
      [0, 0],
      [10, 0],
      [10, 10],
      [0, 10],
      [5, 5],
      [3, 7],
    ]);
    expect(h).toHaveLength(4);
    expect(area(h)).toBeCloseTo(100);
  });

  it('resamples a line at a fixed step', () => {
    const r = resample(
      [
        [0, 0],
        [10, 0],
      ],
      2,
      false,
    );
    expect(r.map((p) => p[0])).toEqual([0, 2, 4, 6, 8, 10]);
  });

  it('ellipse bounds match its radii', () => {
    const b = bounds(ellipsePoints(0, 0, 5, 3, 360));
    expect(b.w).toBeCloseTo(10, 1);
    expect(b.h).toBeCloseTo(6, 1);
  });
});

describe('lines', () => {
  const line = [
    [0, 0],
    [40, 0],
  ] as const;

  it('wobble is deterministic per seed and differs between boil variants', () => {
    const a = wobble(line, { seed: 1, closed: false });
    expect(wobble(line, { seed: 1, closed: false })).toEqual(a);
    expect(wobble(line, { seed: 2, closed: false })).not.toEqual(a);
  });

  it('a stroke tapers to points at both ends', () => {
    const o = strokeOutline(line, { w: 2, amp: 0, taper: 0.3 });
    const half = o.length / 2;
    const widthAt = (i: number) =>
      Math.hypot(o[i]![0] - o[o.length - 1 - i]![0], o[i]![1] - o[o.length - 1 - i]![1]);
    expect(widthAt(0)).toBeLessThan(0.6);
    expect(widthAt(Math.floor(half / 2))).toBeGreaterThan(1.4);
  });
});

describe('projection', () => {
  it('uses the dimetric vertical scale', () => {
    expect(Z_SCALE).toBeCloseTo(Math.SQRT2 * Math.cos(Math.PI / 6));
    const iso = new Iso(10, 0, 0);
    expect(iso.p(1, 0, 0)).toEqual([10, 5]);
    expect(iso.p(0, 1, 0)).toEqual([-10, 5]);
    expect(iso.p(0, 0, 1)[1]).toBeCloseTo(-10 * Z_SCALE);
  });

  it('nearer points sort later', () => {
    expect(Iso.depth(1, 1, 0)).toBeGreaterThan(Iso.depth(0, 0, 0));
  });
});

describe('maths', () => {
  it('roman numerals', () => {
    expect(roman(4)).toBe('iv');
    expect(roman(19)).toBe('xix');
    expect(roman(1999)).toBe('mcmxcix');
    expect(() => roman(0)).toThrow();
  });

  it('easing hits its endpoints', () => {
    expect(easeInOutCubic(0)).toBe(0);
    expect(easeInOutCubic(1)).toBe(1);
    expect(easeInOutCubic(0.5)).toBeCloseTo(0.5);
    expect(smoothstep(0, 1, -1)).toBe(0);
    expect(smoothstep(0, 1, 2)).toBe(1);
  });
});
