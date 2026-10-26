/**
 * Costume layers. A Look describes a character in generic garments (coat, suit,
 * robe...) and materials; `buildParts` turns a solved skeleton into body volumes,
 * each a stack of rings whose projected convex hull becomes one printed shape.
 */
import type { Tones } from '../ink/inks';
import type { V3 } from '../iso/iso';
import {
  ADULT,
  IDENTITY,
  add,
  apply,
  mix3,
  mm,
  rotX,
  rotZ,
  type Body,
  type M3,
  type Skeleton,
} from './skeleton';

export interface Material {
  base: Tones;
  /** Overprinted on the side away from the light; null for none. */
  shade?: Tones | null;
  /** Leather or silk: a paper-white streak on the lit edge. */
  sheen?: boolean;
  /** Fold lines: paper-light on dark cloth, ink-dark on pale cloth. */
  folds?: 'light' | 'dark';
}

export type HairStyle = 'short' | 'slick' | 'shaved' | 'long' | 'dreads' | 'bun' | 'bob' | 'tight';

export interface Look {
  body?: Body;
  skin: Material;
  hair: { style: HairStyle; mat: Material };
  top: {
    kind: 'longcoat' | 'jacket' | 'shirt' | 'robe' | 'housecoat' | 'hoodie';
    mat: Material;
    /** Hem drop below the waist in metres (coats and robes). */
    length?: number;
    collar?: 'high' | 'lapel' | 'hood' | 'none';
    /** Shirt showing in a jacket's V. */
    inner?: Material;
    tie?: Material;
  };
  legs: Material;
  shoes: Material;
  glasses?: { kind: 'round' | 'narrow' | 'oval'; mat: Material };
  beard?: Material;
  apron?: Material;
  /** Film-specific details (an earpiece, a cigarette...). */
  extras?: (sk: Skeleton, look: Look) => FigurePart[];
}

export type Layer =
  'arm' | 'leg' | 'skirt' | 'torso' | 'apron' | 'neck' | 'collar' | 'head' | 'hair' | 'face' | 'front';

export interface FigurePart {
  name: string;
  rings: V3[][];
  mat: Material;
  layer: Layer;
  side?: 'l' | 'r';
  /** Draw without an outline (lenses, small marks). */
  bare?: boolean;
  /** Extra draw-order nudge within its layer. */
  bias?: number;
}

/** A ring of points around a bone at centre c, in the plane of frame F's x and y axes. */
export function ring(c: V3, F: M3, a: number, b = a, off: V3 = [0, 0, 0], n = 14): V3[] {
  const u = apply(F, [1, 0, 0]);
  const v = apply(F, [0, 1, 0]);
  const cc = add(c, apply(F, off));
  const out: V3[] = [];
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2;
    const ca = a * Math.cos(t);
    const sb = b * Math.sin(t);
    out.push([cc[0] + u[0] * ca + v[0] * sb, cc[1] + u[1] * ca + v[1] * sb, cc[2] + u[2] * ca + v[2] * sb]);
  }
  return out;
}

/** The yaw-only frame of the pelvis, for things that hang plumb (hems). */
export function yawFrame(F: M3): M3 {
  return rotZ(Math.atan2(F[3]!, F[0]!));
}

/** Builds the body volumes of a look on a solved skeleton. */
export function buildParts(sk: Skeleton, look: Look, flutter = 0): FigurePart[] {
  const { J, F } = sk;
  const B = look.body ?? ADULT;
  const s = B.hipH / ADULT.hipH;
  const P: FigurePart[] = [];
  const part = (p: FigurePart) => P.push(p);
  const sleeves = look.top.kind === 'shirt' ? look.top.mat : look.top.mat;
  const coatish = ['longcoat', 'robe', 'housecoat'].includes(look.top.kind);
  const bulk = coatish || look.top.kind === 'hoodie' ? 1.12 : look.top.kind === 'jacket' ? 1.06 : 1;

  for (const k of ['l', 'r'] as const) {
    part({
      name: `${k}thigh`,
      layer: 'leg',
      side: k,
      mat: look.legs,
      rings: [
        ring(J[`${k}Hip`], F[`${k}Thigh`], 0.085 * s),
        ring(mix3(J[`${k}Hip`], J[`${k}Kn`], 0.45), F[`${k}Thigh`], 0.075 * s),
        ring(J[`${k}Kn`], F[`${k}Thigh`], 0.055 * s),
      ],
    });
    part({
      name: `${k}shin`,
      layer: 'leg',
      side: k,
      mat: look.legs,
      rings: [
        ring(J[`${k}Kn`], F[`${k}Shin`], 0.056 * s),
        ring(mix3(J[`${k}Kn`], J[`${k}An`], 0.3), F[`${k}Shin`], 0.058 * s),
        ring(J[`${k}An`], F[`${k}Shin`], 0.04 * s),
      ],
    });
    part({
      name: `${k}shoe`,
      layer: 'leg',
      side: k,
      bias: 0.5,
      mat: look.shoes,
      rings: [
        ring(J[`${k}An`], F[`${k}Shin`], 0.045 * s, 0.048 * s, [0, 0, 0.06 * s]),
        ring(J[`${k}An`], F[`${k}Foot`], 0.048 * s, 0.058 * s, [0, 0.01, -0.02 * s]),
        [J[`${k}Toe`], add(J[`${k}Toe`], [0, 0, 0.045 * s]), J[`${k}Heel`]],
        ring(J[`${k}Toe`], F[`${k}Foot`], 0.038 * s, 0.02 * s, [0, -0.03 * s, 0.02 * s]),
      ],
    });
    part({
      name: `${k}upper`,
      layer: 'arm',
      side: k,
      mat: sleeves,
      rings: [
        ring(J[`${k}Sh`], F[`${k}Arm`], 0.058 * s * bulk),
        ring(J[`${k}El`], F[`${k}Arm`], 0.046 * s * bulk),
      ],
    });
    part({
      name: `${k}fore`,
      layer: 'arm',
      side: k,
      mat: sleeves,
      rings: [
        ring(J[`${k}El`], F[`${k}Fore`], 0.046 * s * bulk),
        ring(J[`${k}Wr`], F[`${k}Fore`], 0.038 * s * bulk, 0.038 * s * bulk, [0, 0, 0.03 * s]),
      ],
    });
    part({
      name: `${k}hand`,
      layer: 'arm',
      side: k,
      bias: 0.5,
      mat: look.skin,
      rings: [
        ring(J[`${k}Wr`], F[`${k}Hand`], 0.03 * s, 0.018 * s),
        ring(mix3(J[`${k}Wr`], J[`${k}Tip`], 0.55), F[`${k}Hand`], 0.04 * s, 0.016 * s),
        ring(J[`${k}Tip`], F[`${k}Hand`], 0.022 * s, 0.012 * s),
      ],
    });
  }

  // Skirts hang plumb from the waist and swing with motion; they enclose the thighs.
  const yawF = yawFrame(F.root);
  if (coatish || look.top.kind === 'jacket') {
    const drop = (look.top.length ?? (look.top.kind === 'jacket' ? 0.26 : 0.68)) * s;
    const hemZ = Math.max(0.06, J.waist[2] - drop);
    const knees = mix3(J.lKn, J.rKn, 0.5);
    const swing = apply(yawF, [0, flutter * 0.18 * s, 0]);
    const hem: V3 = add(
      [J.waist[0] * 0.65 + knees[0] * 0.35, J.waist[1] * 0.65 + knees[1] * 0.35, hemZ],
      swing,
    );
    const flare = look.top.kind === 'jacket' ? 0.17 : look.top.kind === 'robe' ? 0.23 : 0.25;
    const rings = [
      ring(J.waist, F.lower, 0.165 * s, 0.12 * s),
      ring(J.pelvis, F.root, 0.19 * s, 0.14 * s, [0, -0.01, -0.05 * s]),
      ring(hem, yawF, flare * s, (flare - 0.04) * s, [0, -0.02, 0]),
    ];
    if (drop > 0.4 * s)
      rings.push(
        ring(J.lKn, IDENTITY, 0.07 * s, 0.07 * s, [0, 0, 0.04]),
        ring(J.rKn, IDENTITY, 0.07 * s, 0.07 * s, [0, 0, 0.04]),
      );
    part({ name: 'skirt', layer: 'skirt', mat: look.top.mat, rings });
  }
  part({
    name: 'torso',
    layer: 'torso',
    mat: look.top.mat,
    rings: [
      ring(J.pelvis, F.root, 0.165 * s * bulk, 0.11 * s * bulk),
      ring(J.waist, F.lower, 0.15 * s * bulk, 0.11 * s * bulk),
      ring(J.chest, F.upper, 0.18 * s * bulk, 0.12 * s * bulk),
      ring(J.neck, F.upper, 0.205 * s * bulk, 0.09 * s * bulk, [0, -0.005, -0.04 * s]),
    ],
  });
  if (look.apron) {
    part({
      name: 'apron',
      layer: 'apron',
      mat: look.apron,
      rings: [
        ring(J.chest, F.upper, 0.12 * s, 0.02 * s, [0, 0.12 * s, -0.04]),
        ring(J.waist, F.lower, 0.15 * s, 0.02 * s, [0, 0.12 * s, 0]),
        ring(J.pelvis, F.root, 0.17 * s, 0.03 * s, [0, 0.13 * s, -0.35 * s]),
      ],
    });
  }
  part({
    name: 'neck',
    layer: 'neck',
    mat: look.skin,
    rings: [
      ring(J.neck, F.upper, 0.048 * s),
      ring(J.neck, F.head, 0.045 * s, 0.045 * s, [0, 0.005, 0.09 * s]),
    ],
  });
  if (look.top.collar === 'high') {
    part({
      name: 'collar',
      layer: 'collar',
      mat: look.top.mat,
      rings: [
        ring(J.neck, F.upper, 0.085 * s, 0.08 * s, [0, -0.01, -0.01]),
        ring(J.neck, F.upper, 0.078 * s, 0.075 * s, [0, -0.015, 0.085 * s]),
      ],
    });
  } else if (look.top.collar === 'hood') {
    part({
      name: 'hood',
      layer: 'collar',
      mat: look.top.mat,
      rings: [
        ring(J.neck, F.upper, 0.13 * s, 0.1 * s, [0, -0.06, -0.02]),
        ring(J.neck, F.upper, 0.1 * s, 0.06 * s, [0, -0.09, 0.05]),
      ],
    });
  }

  // Shirt V, tie and lapels sit on the chest front.
  if (look.top.kind === 'jacket' && look.top.inner) {
    const f = (x: number, z: number, y = 0.125): V3 => add(J.chest, apply(F.upper, [x * s, y * s, z * s]));
    part({
      name: 'shirt',
      layer: 'front',
      bare: true,
      mat: look.top.inner,
      rings: [[f(-0.055, 0.17, 0.09), f(0.055, 0.17, 0.09), f(0, -0.06)]],
    });
    if (look.top.tie)
      part({
        name: 'tie',
        layer: 'front',
        bias: 0.2,
        bare: true,
        mat: look.top.tie,
        rings: [
          [
            f(-0.012, 0.15, 0.1),
            f(0.012, 0.15, 0.1),
            f(0.016, -0.02, 0.127),
            f(0, -0.06, 0.128),
            f(-0.016, -0.02, 0.127),
          ],
        ],
      });
  }

  const H = J.head;
  const HF = F.head;
  part({
    name: 'head',
    layer: 'head',
    mat: look.skin,
    rings: [
      ring(H, HF, 0.062 * s, 0.075 * s, [0, -0.005, 0.085 * s]),
      ring(H, HF, 0.082 * s, 0.097 * s, [0, 0, 0.02 * s]),
      ring(H, HF, 0.075 * s, 0.093 * s, [0, 0.008, -0.04 * s]),
      ring(H, HF, 0.048 * s, 0.045 * s, [0, 0.045 * s, -0.105 * s]),
    ],
  });
  const hair = hairRings(look.hair.style, H, HF, s);
  if (hair.length) part({ name: 'hair', layer: 'hair', mat: look.hair.mat, rings: hair });
  if (look.beard) {
    part({
      name: 'beard',
      layer: 'face',
      mat: look.beard,
      rings: [
        ring(H, HF, 0.07 * s, 0.07 * s, [0, 0.03, -0.06 * s]),
        ring(H, HF, 0.045 * s, 0.04 * s, [0, 0.055 * s, -0.125 * s]),
      ],
    });
  }
  if (look.glasses) {
    const [rx, ry] =
      look.glasses.kind === 'round'
        ? [0.018, 0.017]
        : look.glasses.kind === 'narrow'
          ? [0.025, 0.011]
          : [0.022, 0.015];
    for (const side of [-1, 1]) {
      // Lenses stand upright on the face, so their ring lies in the head's x-z plane.
      const c = add(H, apply(HF, [side * 0.037 * s, 0.093 * s, 0.004 * s]));
      part({
        name: `lens${side}`,
        layer: 'face',
        bare: true,
        bias: 0.5,
        mat: look.glasses.mat,
        rings: [ring(c, mm(HF, rotX(Math.PI / 2)), rx * s, ry * s)],
      });
    }
  }
  if (look.extras) P.push(...look.extras(sk, look));
  return P;
}

function hairRings(style: HairStyle, H: V3, HF: M3, s: number): V3[][] {
  const r = (a: number, b: number, off: V3) =>
    ring(H, HF, a * s, b * s, [off[0] * s, off[1] * s, off[2] * s]);
  switch (style) {
    case 'shaved':
      return [];
    case 'slick':
      return [
        r(0.052, 0.062, [0, -0.012, 0.11]),
        r(0.085, 0.096, [0, -0.012, 0.065]),
        r(0.082, 0.07, [0, -0.04, -0.015]),
      ];
    case 'tight':
      return [
        r(0.054, 0.062, [0, -0.012, 0.108]),
        r(0.086, 0.094, [0, -0.02, 0.055]),
        r(0.08, 0.07, [0, -0.045, -0.03]),
        r(0.03, 0.03, [0, -0.1, 0.0]),
      ];
    case 'bun':
      return [
        r(0.054, 0.062, [0, -0.012, 0.108]),
        r(0.086, 0.094, [0, -0.02, 0.055]),
        r(0.08, 0.07, [0, -0.045, -0.03]),
        r(0.04, 0.04, [0, -0.11, 0.06]),
      ];
    case 'bob':
      return [
        r(0.056, 0.066, [0, -0.01, 0.112]),
        r(0.095, 0.104, [0, -0.015, 0.05]),
        r(0.1, 0.09, [0, -0.03, -0.07]),
      ];
    case 'long':
      return [
        r(0.056, 0.066, [0, -0.01, 0.112]),
        r(0.094, 0.1, [0, -0.02, 0.05]),
        r(0.1, 0.07, [0, -0.05, -0.08]),
        r(0.1, 0.05, [0, -0.06, -0.2]),
      ];
    case 'dreads':
      return [
        r(0.06, 0.07, [0, -0.01, 0.115]),
        r(0.1, 0.106, [0, -0.02, 0.05]),
        r(0.12, 0.08, [0, -0.05, -0.1]),
        r(0.13, 0.06, [0, -0.07, -0.26]),
      ];
    case 'short':
    default:
      return [
        r(0.05, 0.06, [0, -0.012, 0.108]),
        r(0.086, 0.092, [0, -0.022, 0.06]),
        r(0.084, 0.07, [0, -0.045, -0.02]),
        r(0.07, 0.05, [0, -0.06, -0.06]),
      ];
  }
}
