import { polyPath, type Pt } from '@engine/geom';
import type { Print } from '@engine/ink/print';
import { wobble } from '@engine/line/stroke';

/** The white rabbit, sitting, facing right, in a unit box. */
const RABBIT: readonly Pt[] = [
  [0.05, 1],
  [0.0, 0.8],
  [0.08, 0.6],
  [0.25, 0.5],
  [0.45, 0.48],
  [0.58, 0.4],
  [0.6, 0.22],
  [0.56, 0.0],
  [0.66, 0.02],
  [0.7, 0.2],
  [0.74, 0.02],
  [0.82, 0.05],
  [0.78, 0.26],
  [0.86, 0.36],
  [0.92, 0.44],
  [0.86, 0.5],
  [0.74, 0.54],
  [0.72, 0.72],
  [0.8, 0.94],
  [0.7, 1],
];

export function rabbitPoints(x: number, y: number, size: number, flip = false): Pt[] {
  return RABBIT.map(([u, v]) => [x + (flip ? 1 - u : u) * size, y + v * size] as const);
}

/**
 * Prints the white rabbit as bare paper: white is the absence of ink. `size` is in
 * sheet units; small rabbits only resolve when zoomed in.
 */
export function whiteRabbit(
  print: Print,
  x: number,
  y: number,
  size: number,
  { flip = false, seed = 1 } = {},
): void {
  print.erase(
    polyPath(
      wobble(rabbitPoints(x, y, size, flip), { amp: size * 0.012, seed, step: Math.max(0.3, size / 30) }),
    ),
  );
}
