import { polyPath, type Pt } from '@engine/geom';
import type { Print } from '@engine/ink/print';
import { strokeOutline } from '@engine/line/stroke';
import { rng } from '@engine/rng';

/**
 * Strokes in a unit cell (x right, y down) that combine into katakana-like and
 * numeral-like characters. Nothing here is a real letter: the code reads as code
 * without any text rendering.
 */
const PARTS: readonly (readonly Pt[])[] = [
  [
    [0.1, 0.12],
    [0.9, 0.12],
  ],
  [
    [0.15, 0.5],
    [0.85, 0.5],
  ],
  [
    [0.5, 0.05],
    [0.5, 0.95],
  ],
  [
    [0.85, 0.15],
    [0.75, 0.55],
    [0.35, 0.95],
  ],
  [
    [0.2, 0.2],
    [0.35, 0.45],
  ],
  [
    [0.55, 0.6],
    [0.85, 0.9],
  ],
  [
    [0.15, 0.85],
    [0.85, 0.85],
  ],
  [
    [0.2, 0.1],
    [0.2, 0.9],
  ],
  [
    [0.8, 0.1],
    [0.8, 0.9],
  ],
  [
    [0.15, 0.3],
    [0.85, 0.3],
    [0.6, 0.9],
  ],
  [
    [0.3, 0.1],
    [0.15, 0.5],
    [0.45, 0.45],
    [0.75, 0.9],
  ],
];

/** The strokes of one glyph; the same seed always gives the same character. */
export function glyph(seed: number): Pt[][] {
  const r = rng(seed * 7 + 3);
  const n = 2 + Math.floor(r() * 2.4);
  const out: Pt[][] = [];
  const used = new Set<number>();
  while (out.length < n) {
    const i = Math.floor(r() * PARTS.length);
    if (used.has(i)) continue;
    used.add(i);
    out.push(PARTS[i]!.map(([x, y]) => [x + (r() - 0.5) * 0.08, y + (r() - 0.5) * 0.08] as const));
  }
  return out;
}

/**
 * Prints one glyph through `map`, which takes unit-cell coordinates to the sheet.
 * Glyphs glow on dark screens, so each stroke knocks out a halo before its ink lands.
 */
export function printGlyph(
  print: Print,
  seed: number,
  map: (u: number, v: number) => Pt,
  { w = 0.5, ink = 'green', halo = true, strokeSeed = 1 } = {},
): void {
  for (const [i, s] of glyph(seed).entries()) {
    const pts = s.map(([u, v]) => map(u, v));
    const opts = {
      w,
      seed: strokeSeed + i * 5,
      amp: w * 0.05,
      taper: 0.15,
      step: Math.max(0.2, w * 0.5),
    };
    if (halo) print.erase(polyPath(strokeOutline(pts, { ...opts, w: w * 2.2 })));
    print.ink(polyPath(strokeOutline(pts, opts)), ink);
  }
}
