import { area, bounds, centroid, hull, polyPath, type Pt, type Rect } from '../geom';
import type { Print } from '../ink/print';
import type { Iso, V3 } from '../iso/iso';
import { strokeOutline, wobble } from '../line/stroke';
import { rng } from '../rng';
import { drawFace, drawHairStrands, faceRegion } from './face';
import { buildParts, yawFrame, type FigurePart, type Look } from './look';
import { ADULT, add, apply, dot3, mix3, norm3, solve, type Pose, type Skeleton } from './skeleton';

/** Key light from the upper left and slightly behind, shared by every figure. */
const LIGHT: V3 = norm3([-0.9, -0.15, 1.3]);
/**
 * The grey a fold of cloth casts on the same cloth beneath it, as the alpha of an unscreened
 * key-ink mark: about half coverage once the line plane's edge ramp is applied. A sliver this
 * thin is smaller than a halftone cell, so it cannot be screened.
 */
const SOFT_SHADOW = 0.5;
/** Direction toward the viewer in world space. */
const CAMERA: V3 = norm3([1, 1, 1]);

export interface FigureOptions {
  /** Base seed; vary per boil variant. */
  seed?: number;
  /** Outline pen width in sheet units; defaults by projection scale. */
  lineW?: number;
  /**
   * Print only the legs (and coat skirts) or only the rest, so a set piece such as a
   * table can be drawn between the two halves of someone sitting at it.
   */
  select?: 'all' | 'lower' | 'upper';
}

const isLower = (part: FigurePart): boolean => part.layer === 'leg' || part.layer === 'skirt';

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

const depthOf = (v: V3): number => v[0] + v[1] + v[2];

const faceAway = (sk: Skeleton): boolean => dot3(apply(sk.F.head, [0, 1, 0]), CAMERA) < -0.1;

function rankOf(part: FigurePart, sk: Skeleton): number {
  const { J } = sk;
  const depth = (v: V3) => v[0] + v[1] + v[2];
  const nearArm = depth(J.rSh) > depth(J.lSh) ? 'r' : 'l';
  const nearLeg = depth(J.rHip) > depth(J.lHip) ? 'r' : 'l';
  const away = faceAway(sk);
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
      return away ? -1 : 32 + bias;
    case 'neck':
      return 40;
    case 'collar':
      return 45;
    case 'head':
      return 50;
    case 'hair':
      // Hair always covers the skull; from the front the bare face is cut out of it.
      return 60;
    case 'face':
      return away ? -1 : 70 + bias;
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
  const away = faceAway(f.sk);
  const hasHair = f.parts.some((p) => p.name === 'hair');

  const ranked = f.parts
    .map((part, i) => ({ part, rank: rankOf(part, f.sk) + i * 1e-4 }))
    .filter((r) => r.rank >= 0)
    .filter(
      (r) => (opts.select ?? 'all') === 'all' || (opts.select === 'lower') === isLower(r.part),
    );
  ranked.sort((a, b) => a.rank - b.rank);

  const shapes = ranked
    .map(({ part }) => {
      const pts = hull(part.rings.flat().map(f.project));
      if (pts.length < 3) return null;
      const edge = wobble(pts, {
        amp: 0.16 * Math.sqrt(unit),
        seed: sd(),
        step: Math.max(0.6, unit),
        closed: true,
      });
      return { part, pts, edge };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  // One heavy line round the whole body first; each fill then knocks out its inner half,
  // so only the silhouette keeps a contour and the joints between volumes disappear.
  for (const { part, edge } of shapes)
    if (!part.bare)
      print.stroke(edge, {
        w: lineW * 2.2,
        seed: sd(),
        amp: 0.12 * Math.sqrt(unit),
        closed: true,
        taper: 0,
      });

  const nearArm = depthOf(f.sk.J.rSh) > depthOf(f.sk.J.lSh) ? 'r' : 'l';
  const nearLeg = depthOf(f.sk.J.rHip) > depthOf(f.sk.J.lHip) ? 'r' : 'l';
  const topMat = look.top.mat;
  /**
   * Inner contours only where an edge means something: a limb in front, a new material. A
   * sleeve cut from the same cloth as the body has no seam to draw: the upper arm gets no
   * line at all, and a forearm or collar point that lies over the body only casts a soft
   * grey shadow on it (`soft`), so a pale shirt stays one garment.
   */
  const contour = (part: FigurePart): boolean | 'soft' => {
    if (part.bare) return false;
    switch (part.layer) {
      case 'arm':
        if (part.mat !== topMat) return true;
        if (part.side !== nearArm) return false;
        return part.name.endsWith('fore') ? 'soft' : false;
      case 'leg':
        return part.side === nearLeg || part.name.endsWith('shoe');
      case 'front':
        // Collar points and plackets of the shirt's own cloth only cast a soft shadow.
        return part.mat === topMat ? 'soft' : true;
      case 'torso':
      case 'neck':
        return part.mat !== topMat && part.layer === 'torso';
      default:
        return true;
    }
  };

  for (const { part, pts, edge } of shapes) {
    const path = polyPath(edge);
    silhouette.addPath(path);
    const paint = () => {
      // Dark lenses on a dark face vanish without a thin paper rim around them.
      if (part.name.startsWith('lens'))
        print.erase(
          polyPath(strokeOutline(edge, { w: lineW * 1.2, amp: 0, closed: true, taper: 0 })),
        );
      const line = contour(part);
      if (line === 'soft') {
        // Cloth folded over the same cloth shows as the small grey shadow it casts on what lies
        // beneath, never as a drawn edge. The shadow stays on the body; the part's own fill
        // then knocks it out of itself, leaving a sliver on the side away from the light.
        // Thrown straight down the body, under the fold, where the overhead tube puts it.
        const d = 1.25 * unit;
        const cast = polyPath(edge.map(([x, y]) => [x + 0.2 * d, y + d] as const));
        print.clip(silhouette, () => print.ink(cast, print.key, SOFT_SHADOW));
      }
      print.fill(path, part.mat.base);
      const r = Math.max(1.2, Math.sqrt(area(pts)) * 0.28);
      if (part.mat.shade) {
        const shade = part.mat.shade;
        const lit = polyPath(
          edge.map(([x, y]) => [x + toLight[0] * r, y + toLight[1] * r] as const),
        );
        const b = bounds(edge);
        const cut = new Path2D();
        cut.rect(b.x - 20, b.y - 20, b.w + 40, b.h + 40);
        cut.addPath(lit);
        print.clip(path, () => print.overprint(cut, shade, 'evenodd'));
      }
      if (part.mat.sheen) {
        // Leather catches the key light as a thin paper-white streak along the lit edge.
        const [cx, cy] = centroid(edge);
        const litEdge = edge.filter(
          ([x, y]) => (x - cx) * toLight[0] + (y - cy) * toLight[1] > r * 0.6,
        );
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
      if (part.layer === 'skirt' && part.mat.folds)
        drawFolds(print, f, path, edge, part.mat.folds, unit, sd);
      if (line === true)
        print.stroke(edge, {
          w: lineW,
          seed: sd(),
          amp: 0.12 * Math.sqrt(unit),
          closed: true,
          taper: 0,
        });
    };
    // Hair is cut away from the bare face so the features underneath stay visible.
    const bare = part.name === 'hair' && !away ? faceRegion(f, look, CAMERA) : null;
    const opening = part.name === 'skirt' ? coatOpening(f, look) : null;
    if (opening) {
      // An open coat shows the legs through the split below the waist.
      const keep = new Path2D();
      const b = bounds(edge);
      keep.rect(b.x - 20, b.y - 20, b.w + 40, b.h + 40);
      keep.addPath(polyPath(opening));
      print.clip(keep, paint, 'evenodd');
      print.stroke(opening.slice(0, 2), { w: lineW, seed: sd(), amp: 0.1, taper: 0.3 });
      print.stroke([opening[0]!, opening[2]!], { w: lineW, seed: sd(), amp: 0.1, taper: 0.3 });
    } else if (bare) {
      const keep = new Path2D();
      const b = bounds(edge);
      keep.rect(b.x - 20, b.y - 20, b.w + 40, b.h + 40);
      keep.addPath(polyPath(bare));
      print.clip(keep, paint, 'evenodd');
      const hairline = [...bare.slice(-3), ...bare.slice(0, 5)];
      print.stroke(hairline, {
        w: lineW * 0.8,
        seed: sd(),
        amp: 0.08 * Math.sqrt(unit),
        taper: 0.5,
      });
    } else paint();
    if (part.name === 'hair')
      print.clip(path, () =>
        drawHairStrands(print, f, look, { camera: CAMERA, k: iso.k, seed: sd }),
      );
    if (!away && part.name === (hasHair ? 'hair' : 'head'))
      drawFace(print, f, look, { camera: CAMERA, k: iso.k, seed: sd });
    if (part.name === 'lens1' && look.glasses) drawFrames(print, f, look, lineW, sd);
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

/**
 * The split at the front of a long coat, as a screen triangle (apex, then the two hem
 * corners), or null when the coat's front is turned away.
 */
function coatOpening(f: Placed, look: Look): Pt[] | null {
  if (!['longcoat', 'housecoat'].includes(look.top.kind)) return null;
  const { J, F } = f.sk;
  const yawF = yawFrame(F.root);
  if (dot3(apply(yawF, [0, 1, 0]), CAMERA) < 0.1) return null;
  const s = (look.body ?? ADULT).hipH / ADULT.hipH;
  const drop = (look.top.length ?? 0.68) * s;
  const hemZ = Math.max(0.06, J.waist[2] - drop);
  const mid = mix3(J.lKn, J.rKn, 0.5);
  const base: V3 = [J.waist[0] * 0.65 + mid[0] * 0.35, J.waist[1] * 0.65 + mid[1] * 0.35, hemZ];
  const at = (x: number, y: number, z: number) =>
    f.project(add(base, apply(yawF, [x * s, y * s, z])));
  const rise = (J.waist[2] - hemZ) * 0.55;
  return [at(0, 0.2, rise), at(0.075, 0.24, -0.02), at(-0.075, 0.24, -0.02)];
}

/**
 * The bridge across the nose and the arms back to the ears, as fine lines: with the lens
 * shapes, the frames carry most of how a pair of glasses reads.
 */
function drawFrames(print: Print, f: Placed, look: Look, lineW: number, sd: () => number): void {
  const s = (look.body ?? ADULT).hipH / ADULT.hipH;
  const H = f.sk.J.head;
  const HF = f.sk.F.head;
  const at = (x: number, y: number, z: number) =>
    f.project(add(H, apply(HF, [x * s, y * s, z * s])));
  const w = lineW * 0.55;
  const bridge = look.glasses!.kind === 'oval' ? 0.006 : 0.012;
  print.stroke([at(-0.013, 0.1, bridge), at(0, 0.103, bridge + 0.003), at(0.013, 0.1, bridge)], {
    w,
    amp: 0,
    taper: 0,
  });
  // Pince-nez sit on the nose with no arms.
  if (look.glasses!.kind === 'oval') return;
  for (const side of [-1, 1]) {
    const pts = [
      at(side * 0.058, 0.09, 0.008),
      at(side * 0.08, 0.04, 0.008),
      at(side * 0.084, -0.02, 0.0),
    ];
    print.stroke(pts, { w, amp: 0, taper: 0.1, seed: sd() });
  }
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
    const r = rng(sd());
    for (const i of [-2.2, -0.9, 0.6, 1.8]) {
      const j = i + (r() - 0.5) * 0.8;
      const x0 = top[0] + j * 3 * unit;
      const x1 = top[0] + j * 6.5 * unit + (r() - 0.5) * 3 * unit;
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
