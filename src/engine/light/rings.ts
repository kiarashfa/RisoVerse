import { polyPath, type Pt } from '../geom';
import type { Tones } from '../ink/inks';
import type { Print } from '../ink/print';
import { wobble } from '../line/stroke';

export interface RingOptions {
  /** Knock out what lies beneath (light lifting a dark field) instead of overprinting. */
  knockout?: boolean;
  clip?: Path2D;
  seed?: number;
  amp?: number;
}

/**
 * Stepped light: concentric bands of discrete tone, never a gradient. `ringAt(i)` gives
 * the closed outline of band i (outermost first) and `tonesAt(i, n)` its inks.
 */
export function steppedLight(
  print: Print,
  count: number,
  ringAt: (i: number) => readonly Pt[],
  tonesAt: (i: number, n: number) => Tones,
  { knockout = false, clip, seed = 300, amp = 0.6 }: RingOptions = {},
): void {
  const draw = () => {
    for (let i = 0; i < count; i++) {
      const edge = wobble(ringAt(i), { amp, seed: seed + i * 13, closed: true });
      print.fill(polyPath(edge), tonesAt(i, count), { knockout });
    }
  };
  if (clip) print.clip(clip, draw);
  else draw();
}

/** Mixes a base tone set toward a lit one by k (0..1), per ink. */
export function lightTones(base: Tones, lit: Tones, k: number): Tones {
  const out: Record<string, number> = {};
  for (const id of new Set([...Object.keys(base), ...Object.keys(lit)])) {
    const a = base[id] ?? 0;
    const b = lit[id] ?? 0;
    out[id] = a + (b - a) * k;
  }
  return out;
}
