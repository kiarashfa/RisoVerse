/**
 * Facial features as fine linework laid on the head volume. Every mark is placed on an
 * ellipsoid standing in for the skull, so features slide and foreshorten as the head
 * turns, and marks on the far side of the face are dropped.
 */
import { ellipsePoints, polyPath, type Pt } from '../geom';
import { strokeOutline } from '../line/stroke';
import type { Print } from '../ink/print';
import type { V3 } from '../iso/iso';
import { ADULT, add, apply, dot3, norm3 } from './skeleton';
import type { Face, HairStyle, Look } from './look';
import type { Placed } from './draw';

/** Skull ellipsoid in head-local metres (x right, y forward, z up), matching the head rings. */
const A = 0.082;
const B = 0.098;
const C = 0.125;
const CZ = 0.02;

export interface FaceOptions {
  /** Direction toward the viewer in world space. */
  camera: V3;
  /** Sheet units per metre. */
  k: number;
  seed: () => number;
}

/** How high the hair starts above the eyes, per style, in head-local metres. */
const HAIRLINE: Partial<Record<HairStyle, number>> = {
  receding: 0.075,
  tousled: 0.045,
  beehive: 0.04,
};

/** Maps head-local (x, z) on the face onto the skull's front surface, with visibility. */
function surface(f: Placed, look: Look, camera: V3) {
  const face: Face = look.face ?? {};
  const s = (look.body ?? ADULT).hipH / ADULT.hipH;
  const long = face.length ?? 1;
  const jaw = face.jaw ?? 1;
  const H = f.sk.J.head;
  const HF = f.sk.F.head;
  return (x: number, z: number, lift = 0.002): { at: V3; seen: boolean } => {
    // Coordinates are authored for an average face; a long face stretches below the eyes.
    const zz = z < 0 ? z * long : z;
    // The lower face narrows toward the chin unless the jaw is square.
    const narrow = zz < -0.03 ? 1 - Math.min(0.45, (-0.03 - zz) * 4.2) * (1.4 - 0.4 * jaw) : 1;
    const xx = x / narrow;
    const r = 1 - (xx / A) ** 2 - ((zz - CZ) / C) ** 2;
    const y = B * Math.sqrt(Math.max(0.02, r)) + lift;
    const local: V3 = [x * s, y * s, zz * s];
    const n = norm3(apply(HF, [xx / (A * A), y / (B * B), (zz - CZ) / (C * C)]));
    return { at: add(H, apply(HF, local)), seen: dot3(n, camera) > 0.08 };
  };
}

/**
 * The bare face (hairline to chin) as a screen polygon, so hair can be cut away from it.
 * Null when the face is turned from the viewer.
 */
export function faceRegion(f: Placed, look: Look, camera: V3): Pt[] | null {
  const onFace = surface(f, look, camera);
  const top = HAIRLINE[look.hair.style] ?? 0.05;
  const jaw = look.face?.jaw ?? 1;
  const outline: [number, number][] = [
    [-0.03, top + 0.012],
    [0, top + 0.004],
    [0.03, top + 0.012],
    [0.052, top + 0.004],
    [0.066, top - 0.03],
    [0.07, -0.025],
    [0.07, -0.04],
    [0.05 * jaw, -0.085],
    [0.02 * jaw, -0.108],
    [-0.02 * jaw, -0.108],
    [-0.05 * jaw, -0.085],
    [-0.07, -0.04],
    [-0.07, -0.025],
    [-0.066, top - 0.03],
    [-0.052, top + 0.004],
  ];
  const pts = outline.map(([x, z]) => onFace(x, z, 0));
  const seen = pts.filter((p) => p.seen).length;
  if (seen < 5) return null;
  return pts.map((p) => f.project(p.at));
}

/** Draws a look's face onto a placed figure, after the head and hair, before glasses. */
export function drawFace(print: Print, f: Placed, look: Look, o: FaceOptions): void {
  const face: Face = look.face ?? {};
  const s = (look.body ?? ADULT).hipH / ADULT.hipH;
  const jaw = face.jaw ?? 1;
  const ink = face.ink ?? print.key;
  const px = o.k * s;
  const onFace = surface(f, look, o.camera);
  const H = f.sk.J.head;
  const HF = f.sk.F.head;

  /** A stroke through face points, keeping only the part that faces the viewer. */
  const mark = (pts: readonly (readonly [number, number])[], w: number, taper = 0.45) => {
    const run: Pt[] = [];
    for (const [x, z] of pts) {
      const p = onFace(x, z);
      if (p.seen) run.push(f.project(p.at));
    }
    if (run.length >= 2)
      print.stroke(run, { w: w * px, seed: o.seed(), amp: 0.0008 * px, taper, step: 0.25 }, ink);
  };

  const fill = (
    pts: readonly (readonly [number, number])[],
    tones: Parameters<Print['fill']>[1],
  ) => {
    const proj = pts.map(([x, z]) => onFace(x, z));
    if (proj.filter((p) => p.seen).length < proj.length * 0.6) return;
    print.overprint(polyPath(proj.map((p) => f.project(p.at))), tones);
  };

  const dot = (x: number, z: number, r: number) => {
    const p = onFace(x, z, 0.003);
    if (!p.seen) return;
    const [cx, cy] = f.project(p.at);
    print.ink(polyPath(ellipsePoints(cx, cy, r * px, r * px * 0.9, 10)), ink);
  };

  if (face.stubble) {
    fill(
      [
        [-0.06, -0.04],
        [-0.03, -0.055],
        [0.03, -0.055],
        [0.06, -0.04],
        [0.05, -0.085],
        [0.02, -0.108],
        [-0.02, -0.108],
        [-0.05, -0.085],
      ],
      face.stubble,
    );
  }
  if (face.lips) {
    fill(
      [
        [-0.021, -0.066],
        [-0.008, -0.06],
        [0, -0.062],
        [0.008, -0.06],
        [0.021, -0.066],
        [0.01, -0.075],
        [-0.01, -0.075],
      ],
      face.lips,
    );
  }

  const brow = face.brow ?? 1;
  const lift = (face.browLift ?? 1) * 0.026;
  const glasses = !!look.glasses;
  for (const side of [-1, 1]) {
    const x = (v: number) => side * v;
    if (brow > 0)
      mark(
        [
          [x(0.011), lift - 0.002],
          [x(0.026), lift + 0.004],
          [x(0.044), lift + 0.002],
          [x(0.056), lift - 0.006],
        ],
        0.0055 * brow,
        0.35,
      );
    if (!glasses) {
      const eye = face.eyes ?? 'open';
      if (eye === 'closed') {
        mark(
          [
            [x(0.022), 0.004],
            [x(0.034), 0.0],
            [x(0.047), 0.003],
          ],
          0.003,
        );
      } else {
        const h = eye === 'narrow' ? 0.004 : eye === 'wide' ? 0.009 : 0.0065;
        mark(
          [
            [x(0.021), 0.003],
            [x(0.03), 0.003 + h],
            [x(0.041), 0.003 + h * 0.9],
            [x(0.049), 0.002],
          ],
          0.0034,
          0.3,
        );
        mark(
          [
            [x(0.024), 0.0],
            [x(0.036), -0.003],
            [x(0.046), 0.0],
          ],
          0.0016,
        );
        dot(x(0.035), 0.003, eye === 'narrow' ? 0.0026 : 0.0034);
      }
    }
    if ((face.creases ?? 0) > 0) {
      const c = face.creases!;
      mark(
        [
          [x(0.017), -0.033],
          [x(0.026), -0.05],
          [x(0.028), -0.066],
        ],
        0.0022 * c,
      );
      mark(
        [
          [x(0.06), -0.004],
          [x(0.054), -0.03],
        ],
        0.0018 * c,
      );
    }
    if (face.ears !== false) {
      // Ears sit on the skull's sides; only the one turned toward the viewer shows.
      const local = (y: number, z: number): V3 => [side * (A + 0.004) * s, y * s, z * s];
      const n = norm3(apply(HF, [side, 0, 0]));
      if (dot3(n, o.camera) > 0.15) {
        const pts = [
          [0.0, 0.008],
          [-0.016, 0.018],
          [-0.026, 0.0],
          [-0.02, -0.03],
          [-0.004, -0.036],
        ].map(([y, z]) => f.project(add(H, apply(HF, local(y!, z!)))));
        print.stroke(pts, { w: 0.0035 * px, seed: o.seed(), amp: 0, taper: 0.3, step: 0.25 }, ink);
      }
    }
  }

  const nose = face.nose ?? 'straight';
  const nl = nose === 'long' ? 1.15 : nose === 'small' ? 0.85 : 1;
  const nw = nose === 'broad' ? 1.5 : nose === 'small' ? 0.8 : 1;
  // One shadow line down the side of the bridge, then the base of the nostrils.
  mark(
    [
      [0.009, 0.008],
      [0.01, -0.012 * nl],
      [0.012 * nw, -0.034 * nl],
    ],
    0.0026,
  );
  mark(
    [
      [-0.013 * nw, -0.038 * nl],
      [-0.006 * nw, -0.042 * nl],
      [0, -0.04 * nl],
      [0.006 * nw, -0.042 * nl],
      [0.013 * nw, -0.038 * nl],
    ],
    0.0026,
    0.3,
  );

  const mouth = face.mouth ?? 'closed';
  if (mouth !== 'sealed') {
    const curve = mouth === 'smile' ? -0.005 : 0.001;
    if (mouth === 'open' || mouth === 'shout') {
      const d = mouth === 'shout' ? 0.024 : 0.01;
      const lip = onFace(0, -0.068);
      if (lip.seen) {
        const ring = ellipsePoints(0, -0.068 - d / 2, 0.018, d / 2, 14).map(([x, z]) =>
          onFace(x, z),
        );
        if (ring.every((p) => p.seen)) print.ink(polyPath(ring.map((p) => f.project(p.at))), ink);
      }
    } else {
      mark(
        [
          [-0.021, -0.066 + curve],
          [-0.008, -0.068],
          [0.008, -0.068],
          [0.021, -0.066 + curve],
        ],
        0.003,
        0.4,
      );
    }
    mark(
      [
        [-0.008, -0.08],
        [0.008, -0.08],
      ],
      0.0018,
    );
  }
  // The chin's underside.
  mark(
    [
      [-0.016 * jaw, -0.1],
      [0, -0.103],
      [0.016 * jaw, -0.1],
    ],
    0.002,
  );
}

/**
 * Paper-light strands combed through the hair from the hairline toward the crown, the
 * way a brush or a slick of product catches the light. Call clipped to the hair shape.
 */
export function drawHairStrands(print: Print, f: Placed, look: Look, o: FaceOptions): void {
  if (look.hair.style === 'shaved') return;
  const s = (look.body ?? ADULT).hipH / ADULT.hipH;
  const H = f.sk.J.head;
  const HF = f.sk.F.head;
  const px = o.k * s;
  const up = look.hair.style === 'beehive' ? 0.1 : 0;
  // A few uneven strands on the lit side only; evenly spaced ones read as a knitted cap.
  for (const x of [-0.052, -0.031, -0.012]) {
    const pts: V3[] = [
      [x, 0.07, 0.07],
      [x * 0.92, 0.035, 0.112 + up * 0.5],
      [x * 0.8, -0.02, 0.13 + up],
      [x * 0.75, -0.07, 0.1 + up * 0.6],
    ];
    const run: Pt[] = [];
    for (const p of pts) {
      const n = norm3(apply(HF, [p[0], p[1], p[2] - CZ]));
      if (dot3(n, o.camera) > 0.05)
        run.push(f.project(add(H, apply(HF, [p[0] * s, p[1] * s, p[2] * s]))));
    }
    if (run.length >= 2)
      print.erase(
        polyPath(
          strokeOutline(run, {
            w: 0.0035 * px,
            seed: o.seed(),
            amp: 0.001 * px,
            taper: 0.5,
            step: 0.3,
          }),
        ),
      );
  }
}
