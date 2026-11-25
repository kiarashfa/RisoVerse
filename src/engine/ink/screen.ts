/**
 * Halftone screening and overprint, as pure pixel functions so they run equally in a
 * worker, on the main thread, or under test.
 *
 * Each ink arrives as two alpha planes drawn by `Print`: a tone plane that is screened
 * into dots, and a line plane printed solid. Screening uses a rotated cosine spot
 * function per ink; dots grow round, meet at 50% and close into holes. Coverage then
 * meets the paper as a multiply, so overlaps of inks make the secondaries.
 */
import { TAU, clamp01, smoothstep } from '../math';
import { hash2, vnoise } from '../rng';
import type { Rgb } from './inks';

export interface ScreenInk {
  rgb: Rgb;
  angle: number;
  opacity: number;
  /** Misregistration in sheet units. */
  misreg: readonly [number, number];
}

export interface ScreenGeometry {
  /** Pixel size of the planes. */
  width: number;
  height: number;
  /** Pixels per sheet unit. */
  scale: number;
  /** Sheet-unit origin of pixel (0, 0); keeps dots aligned across separately baked tiles. */
  ox: number;
  oy: number;
  /** Halftone cell size in sheet units. */
  cell: number;
  seed: number;
}

export interface ScreenJob extends ScreenGeometry {
  inks: readonly ScreenInk[];
  /** RGBA buffers as read from the plane canvases; only alpha is used. */
  tone: readonly Uint8ClampedArray[];
  line: readonly Uint8ClampedArray[];
}

/** Anti-aliasing half-width of the dot edge, in threshold units. */
const AA = 0.07;

/** Cosine spot threshold at a lattice-relative position: 0 at a dot centre, 1 between dots. */
export function spot(u: number, v: number): number {
  return 0.5 - 0.25 * (Math.cos(TAU * u) + Math.cos(TAU * v));
}

/**
 * Tone linearisation. A cosine dot does not cover area in proportion to its threshold
 * (a 20% threshold inks only ~13% of the cell), so each density maps to the threshold
 * whose share of the cell equals it: the quantiles of the spot function over one cell.
 */
const TONE_LUT = (() => {
  const N = 128;
  const values = new Float32Array(N * N);
  let k = 0;
  for (let i = 0; i < N; i++)
    for (let j = 0; j < N; j++) values[k++] = spot((i + 0.5) / N, (j + 0.5) / N);
  values.sort();
  const lut = new Float32Array(257);
  for (let i = 1; i < 256; i++) lut[i] = values[Math.floor((i / 256) * values.length)]!;
  lut[256] = 1;
  return lut;
})();

/** The spot threshold that inks a fraction d of each cell. */
export function linearize(d: number): number {
  const x = clamp01(d) * 256;
  const i = Math.floor(x);
  if (i >= 256) return 1;
  const f = x - i;
  return TONE_LUT[i]! * (1 - f) + TONE_LUT[i + 1]! * f;
}

/** Coverage (0..1) of a pixel whose spot threshold is s, for density d. Exact at 0 and 1. */
export function dotCoverage(d: number, s: number): number {
  const dd = -AA + linearize(d) * (1 + 2 * AA);
  return clamp01((dd - s) / (2 * AA) + 0.5);
}

/**
 * Ink starvation: low-frequency mottling plus the odd speck of bare paper. It scales the
 * ink film, not the density, so solids stay solid instead of turning into a screen.
 */
export function dropout(x: number, y: number, seed: number): number {
  const patch = vnoise(x / 14, y / 14, seed) * 0.6 + vnoise(x / 5, y / 5, seed + 3) * 0.4;
  let m = 1 - 0.2 * smoothstep(0.5, 0.85, patch);
  const sp = vnoise(x / 1.25, y / 1.25, seed + 9);
  if (sp > 0.84) m *= 1 - smoothstep(0.84, 0.92, sp);
  return m;
}

/** Position-only screen data, reusable across boil variants of the same tile. */
export interface ScreenCache {
  s: Float32Array;
  h: Float32Array;
  drop: Float32Array;
}

export function cacheKey(g: ScreenGeometry, inkIndex: number, angle: number): string {
  return [inkIndex, angle, g.width, g.height, g.scale, g.ox, g.oy, g.cell, g.seed].join('|');
}

/** Screens one ink into per-pixel coverage. */
export function coverage(
  job: ScreenJob,
  k: number,
  caches?: Map<string, ScreenCache>,
): Float32Array {
  const ink = job.inks[k]!;
  const tone = job.tone[k]!;
  const line = job.line[k]!;
  const { width: W, height: H, scale: S, ox, oy } = job;
  const seed = job.seed * 31 + k * 977;
  const rad = (ink.angle * Math.PI) / 180;
  const ca = Math.cos(rad) / job.cell;
  const sa = Math.sin(rad) / job.cell;
  const key = cacheKey(job, k, ink.angle);
  let cache = caches?.get(key);
  if (!cache) {
    cache = {
      s: new Float32Array(W * H).fill(-1),
      h: new Float32Array(W * H),
      drop: new Float32Array(W * H),
    };
    caches?.set(key, cache);
  }
  const out = new Float32Array(W * H);
  for (let py = 0; py < H; py++) {
    const Y = (py + 0.5) / S + oy;
    for (let px = 0; px < W; px++) {
      const j = py * W + px;
      const t = tone[j * 4 + 3]!;
      const l = line[j * 4 + 3]!;
      if (t === 0 && l === 0) continue;
      if (cache.s[j]! < 0) {
        const X = (px + 0.5) / S + ox;
        let u = X * ca + Y * sa;
        let v = -X * sa + Y * ca;
        const ci = Math.round(u);
        const cj = Math.round(v);
        const h = hash2(ci, cj, seed);
        u += (h - 0.5) * 0.16;
        v += (hash2(cj, ci, seed + 5) - 0.5) * 0.16;
        cache.s[j] = spot(u, v);
        cache.h[j] = h;
        cache.drop[j] = dropout(X, Y, seed);
      }
      let cov = 0;
      if (t) {
        let d = t / 255;
        // Dot gain wanders from cell to cell in the midtones only.
        d += (cache.h[j]! - 0.5) * 0.48 * d * (1 - d);
        cov = dotCoverage(d, cache.s[j]!);
      }
      if (l) {
        const lc = clamp01((l / 255 - 0.3) * 2.6);
        if (lc > cov) cov = lc;
      }
      out[j] = cov * ink.opacity * cache.drop[j]!;
    }
  }
  return out;
}

/**
 * Overprints all inks onto white with multiply, each shifted by its misregistration.
 * The result is opaque and multiply-ready: drawn onto paper with `multiply`, white
 * leaves the paper untouched.
 */
export function overprint(
  job: ScreenJob,
  covs: readonly Float32Array[],
): Uint8ClampedArray<ArrayBuffer> {
  const { width: W, height: H, scale: S } = job;
  const out = new Float32Array(W * H * 3).fill(1);
  job.inks.forEach((ink, k) => {
    const cov = covs[k]!;
    const dx = Math.round(ink.misreg[0] * S);
    const dy = Math.round(ink.misreg[1] * S);
    const r = ink.rgb[0] / 255;
    const g = ink.rgb[1] / 255;
    const b = ink.rgb[2] / 255;
    for (let py = 0; py < H; py++) {
      const sy = py - dy;
      if (sy < 0 || sy >= H) continue;
      for (let px = 0; px < W; px++) {
        const sx = px - dx;
        if (sx < 0 || sx >= W) continue;
        const a = cov[sy * W + sx]!;
        if (a === 0) continue;
        const o = (py * W + px) * 3;
        out[o] = out[o]! * (1 - a + a * r);
        out[o + 1] = out[o + 1]! * (1 - a + a * g);
        out[o + 2] = out[o + 2]! * (1 - a + a * b);
      }
    }
  });
  const px = new Uint8ClampedArray(W * H * 4);
  for (let i = 0, o = 0; i < W * H; i++, o += 3) {
    px[i * 4] = out[o]! * 255;
    px[i * 4 + 1] = out[o + 1]! * 255;
    px[i * 4 + 2] = out[o + 2]! * 255;
    px[i * 4 + 3] = 255;
  }
  return px;
}

/** One ink as its own coloured, alpha-carrying layer, for live misregistration effects. */
export function inkLayer(ink: ScreenInk, cov: Float32Array): Uint8ClampedArray<ArrayBuffer> {
  const px = new Uint8ClampedArray(cov.length * 4);
  for (let i = 0; i < cov.length; i++) {
    const a = cov[i]!;
    if (a === 0) continue;
    px[i * 4] = ink.rgb[0];
    px[i * 4 + 1] = ink.rgb[1];
    px[i * 4 + 2] = ink.rgb[2];
    px[i * 4 + 3] = a * 255;
  }
  return px;
}

export type ScreenOutput =
  | { kind: 'merged'; pixels: Uint8ClampedArray<ArrayBuffer> }
  | { kind: 'layers'; layers: Uint8ClampedArray<ArrayBuffer>[] };

/** Screens a job into either one merged multiply image or one layer per ink. */
export function runScreen(
  job: ScreenJob,
  mode: 'merged' | 'layers',
  caches?: Map<string, ScreenCache>,
): ScreenOutput {
  const covs = job.inks.map((_, k) => coverage(job, k, caches));
  return mode === 'merged'
    ? { kind: 'merged', pixels: overprint(job, covs) }
    : { kind: 'layers', layers: job.inks.map((ink, k) => inkLayer(ink, covs[k]!)) };
}
