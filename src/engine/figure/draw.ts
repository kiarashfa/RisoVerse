import { area, bounds, centroid, hull, polyPath, type Pt, type Rect } from '../geom';
import type { Print } from '../ink/print';
import type { Iso, V3 } from '../iso/iso';
import { strokeOutline, wobble } from '../line/stroke';
import { buildParts, type FigurePart, type Look } from './look';
import { apply, dot3, norm3, solve, type Pose, type Skeleton } from './skeleton';

/** Key light from the upper left and slightly behind, shared by every figure. */
const LIGHT: V3 = norm3([-0.9, -0.15, 1.3]);
/** Direction toward the viewer in world space. */
const CAMERA: V3 = norm3([1, 1, 1]);

export interface FigureOptions {
  /** Base seed; vary per boil variant. */
  seed?: number;
  /** Outline pen width in sheet units; defaults by projection scale. */
  lineW?: number;
}

export interface Placed {
  sk: Skeleton;
  parts: FigurePart[];
  project: (p: V3) => Pt;
}

/** Solves a posed look at a world position (z included). */
export function place(iso: Iso, at: V3, p: Pose, look: Look): Placed {
  const sk = solve(p, look.body);
  const parts = buildParts(sk, look, p.flutter);
  return { sk, parts, project: (q) => iso.p(at[0] + q[0], at[1] + q[1], at[2] + q[2]) };
}

/** Screen bounds of a placed figure, padded for outline and wobble. */
export function figureBounds(f: Placed, pad = 3): Rect {
  const pts = f.parts.flatMap((p) => p.rings.flat().map(f.project));
  const b = bounds(pts);
  return { x: b.x - pad, y: b.y - pad, w: b.w + pad * 2, h: b.h + pad * 2 };
}

function rankOf(part: FigurePart, sk: Skeleton): number {
  const { J, F } = sk;
  const depth = (v: V3) => v[0] + v[1] + v[2];
  const nearArm = depth(J.rSh) > depth(J.lSh) ? 'r' : 'l';
  const nearLeg = depth(J.rHip) > depth(J.lHip) ? 'r' : 'l';
  const faceAway = dot3(apply(F.head, [0, 1, 0]), CAMERA) < -0.1;
  const bias = part.bias ?? 0;
  switch (part.layer) {
    case 'arm':
      return (part.side === nearArm ? 90 : 0) + bias;
    case 'leg':
      return (part.side === nearLeg ? 12 : 10) + bias;
    case 'skirt':
      return 20;
    case 'torso':
      return 30;
    case 'apron':
      return 31;
    case 'front':
      return faceAway ? -1 : 32 + bias;
    case 'neck':
      return 40;
    case 'collar':
      return 45;
    case 'head':
      return faceAway ? 62 : 50;
    case 'hair':
      return faceAway ? 50 : 60;
    case 'face':
      return faceAway ? -1 : 70 + bias;
  }
}

/**
 * Prints a figure: each body volume is the convex hull of its projected rings, filled,
 * shaded with a crescent away from the light, and outlined. Returns the silhouette so
 * callers can build a knock-out mask.
 */
export function drawFigure(
  print: Print,
  iso: Iso,
  at: V3,
  p: Pose,
  look: Look,
  opts: FigureOptions = {},
): Path2D {
  const f = place(iso, at, p, look);
  const unit = iso.k / 48;
  const lineW = opts.lineW ?? 0.55 + 0.35 * unit;
  let n = 0;
  const seed = opts.seed ?? 1;
  const sd = () => seed * 7919 + n++ * 37;
  const l0 = iso.p(0, 0, 0);
  const l1 = iso.p(LIGHT[0], LIGHT[1], LIGHT[2]);
  const ll = Math.hypot(l1[0] - l0[0], l1[1] - l0[1]) || 1;
  const toLight: Pt = [(l1[0] - l0[0]) / ll, (l1[1] - l0[1]) / ll];
  const silhouette = new Path2D();

  const ranked = f.parts
    .map((part, i) => ({ part, rank: rankOf(part, f.sk) + i * 1e-4 }))
    .filter((r) => r.rank >= 0);
  ranked.sort((a, b) => a.rank - b.rank);

  for (const { part } of ranked) {
    const pts = hull(part.rings.flat().map(f.project));
    if (pts.length < 3) continue;
    const edge = wobble(pts, {
      amp: 0.16 * Math.sqrt(unit),
      seed: sd(),
      step: Math.max(0.6, unit),
      closed: true,
    });
    const path = polyPath(edge);
    silhouette.addPath(path);
    print.fill(path, part.mat.base);
    const r = Math.max(1.2, Math.sqrt(area(pts)) * 0.28);
    if (part.mat.shade) {
      const shade = part.mat.shade;
      const lit = polyPath(edge.map(([x, y]) => [x + toLight[0] * r, y + toLight[1] * r] as const));
      const b = bounds(edge);
      const cut = new Path2D();
      cut.rect(b.x - 20, b.y - 20, b.w + 40, b.h + 40);
      cut.addPath(lit);
      print.clip(path, () => print.overprint(cut, shade, 'evenodd'));
    }
    if (part.mat.sheen) {
      // Leather catches the key light as a thin paper-white streak along the lit edge.
      const [cx, cy] = centroid(edge);
      const litEdge = edge.filter(([x, y]) => (x - cx) * toLight[0] + (y - cy) * toLight[1] > r * 0.6);
      if (litEdge.length > 4)
        print.clip(path, () =>
          print.erase(
            polyPath(
              strokeOutline(litEdge.slice(1, -1), {
                w: 0.65 * Math.sqrt(unit),
                seed: sd(),
                amp: 0.2,
                taper: 0.4,
              }),
            ),
          ),
        );
    }
    if (part.layer === 'skirt' && part.mat.folds) drawFolds(print, f, path, edge, part.mat.folds, unit, sd);
    if (!part.bare)
      print.stroke(edge, { w: lineW, seed: sd(), amp: 0.12 * Math.sqrt(unit), closed: true, taper: 0 });
    if (part.name.startsWith('lens')) {
      // A glint on each lens.
      const [cx, cy] = centroid(edge);
      print.erase(
        polyPath(
          strokeOutline(
            [
              [cx - 0.9 * unit, cy - 0.5 * unit],
              [cx - 0.2 * unit, cy - 0.7 * unit],
            ],
            { w: 0.35 * Math.sqrt(unit), seed: sd(), amp: 0.03 },
          ),
        ),
      );
    }
  }
  return silhouette;
}

/** Creases running from the waist into the hem. */
function drawFolds(
  print: Print,
  f: Placed,
  clip: Path2D,
  edge: Pt[],
  kind: 'light' | 'dark',
  unit: number,
  sd: () => number,
) {
  const top = f.project(f.sk.J.waist);
  const b = bounds(edge);
  print.clip(clip, () => {
    for (let i = -2; i <= 2; i++) {
      const x0 = top[0] + i * 3 * unit;
      const x1 = top[0] + i * 6.5 * unit + (i % 2) * 2 * unit;
      const pts: Pt[] = [
        [x0, top[1] + 6 * unit],
        [(x0 + x1) / 2 + unit, (top[1] + b.y + b.h) / 2],
        [x1, b.y + b.h - 1],
      ];
      const path = polyPath(
        strokeOutline(pts, { w: 0.5 * Math.sqrt(unit), seed: sd(), amp: 0.3, taper: 0.5 }),
      );
      if (kind === 'light') print.erase(path);
      else print.ink(path);
    }
  });
}
