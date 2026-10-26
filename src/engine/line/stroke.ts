import { clamp01 } from '../math';
import { noise1 } from '../rng';
import { normals, resample, type Pt } from '../geom';

export interface WobbleOptions {
  /** Peak displacement in sheet units. */
  amp?: number;
  seed?: number;
  /** Resampling step in sheet units. */
  step?: number;
  closed?: boolean;
}

/**
 * Displaces a path along its normals with seeded, low-frequency noise: the tremor of a
 * hand-drawn line. Different seeds give the boil variants of the same drawing.
 */
export function wobble(
  pts: readonly Pt[],
  { amp = 0.6, seed = 1, step = 2, closed = true }: WobbleOptions = {},
): Pt[] {
  if (pts.length < 2) return [...pts];
  const r = resample(pts, step, closed);
  const n = normals(r, closed);
  return r.map((p, i) => {
    const s = i * step;
    const o = amp * (noise1(s / 16, seed) + 0.35 * noise1(s / 5, seed + 7));
    const ni = n[i]!;
    return [p[0] + ni[0] * o, p[1] + ni[1] * o] as const;
  });
}

export interface StrokeOptions {
  /** Nominal pen width in sheet units. */
  w?: number;
  seed?: number;
  /** Tremor amplitude in sheet units. */
  amp?: number;
  /** Fraction of the length (capped) over which each end tapers to a point. */
  taper?: number;
  closed?: boolean;
  step?: number;
}

/**
 * A tapered, wobbling ink stroke, returned as the outline polygon to fill. Closed loops
 * overshoot their start slightly instead of meeting cleanly, as a pen does.
 */
export function strokeOutline(pts: readonly Pt[], opts: StrokeOptions = {}): Pt[] {
  const { w = 1, seed = 1, amp = 0.5, taper = 0.25, closed = false, step = 1.5 } = opts;
  let src: readonly Pt[] = pts;
  if (closed) {
    const loop = resample(pts, step, true);
    const k = Math.max(2, Math.round(loop.length * 0.04));
    src = loop.concat(loop.slice(0, k));
  }
  const r = resample(src, step, false);
  if (r.length < 2) return [];
  const n = normals(r, false);
  const L = (r.length - 1) * step;
  const tl = Math.min(L * taper, 14);
  const left: Pt[] = [];
  const right: Pt[] = [];
  for (let i = 0; i < r.length; i++) {
    const s = i * step;
    const o = amp * (noise1(s / 14, seed) + 0.3 * noise1(s / 4.5, seed + 3));
    const ends = tl > 0 ? Math.pow(clamp01(Math.min(s, L - s) / tl), 0.55) : 1;
    const hw = 0.5 * w * (0.2 + 0.8 * ends) * (1 + 0.2 * noise1(s / 9, seed + 11));
    const p = r[i]!;
    const ni = n[i]!;
    const x = p[0] + ni[0] * o;
    const y = p[1] + ni[1] * o;
    left.push([x + ni[0] * hw, y + ni[1] * hw]);
    right.push([x - ni[0] * hw, y - ni[1] * hw]);
  }
  return left.concat(right.reverse());
}
