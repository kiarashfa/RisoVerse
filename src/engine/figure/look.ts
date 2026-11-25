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

export type HairStyle =
  | 'short'
  | 'slick'
  | 'shaved'
  | 'long'
  | 'dreads'
  | 'bun'
  | 'bob'
  | 'tight'
  | 'receding'
  | 'tousled'
  | 'beehive';

export interface Look {
  body?: Body;
  skin: Material;
  hair: { style: HairStyle; mat: Material };
  top: {
    kind: 'longcoat' | 'jacket' | 'shirt' | 'robe' | 'housecoat' | 'hoodie';
    mat: Material;
    /** Hem drop below the waist in metres (coats and robes). */
    length?: number;
    /** `shirt` is a dress shirt's turned-down collar: a band round the neck and two points. */
    collar?: 'high' | 'lapel' | 'hood' | 'shirt' | 'none';
    /** Shirt showing in a jacket's V. */
    inner?: Material;
    /** Sleeve length; short and none show the skin of the forearm or the whole arm. */
    sleeves?: 'long' | 'short' | 'none';
    tie?: Material;
  };
  legs: Material;
  shoes: Material;
  glasses?: { kind: 'round' | 'narrow' | 'oval'; mat: Material };
  beard?: Material;
  apron?: Material;
  /** Body shape on top of the skeleton's bone lengths: 1 is average for each girth. */
  build?: Build;
  /** Face shape and features, which carry most of a likeness. */
  face?: Face;
  /** Hand shapes by side; an open, flat hand when left out. */
  hands?: Partial<Record<'l' | 'r', HandShape>>;
  /** Film-specific details (an earpiece, a cigarette...). */
  extras?: (sk: Skeleton, look: Look) => FigurePart[];
}

/** A flat open hand, a closed fist, or a fist with the middle finger raised. */
export type HandShape = 'open' | 'fist' | 'finger';

/** Girth multipliers for the body volumes. */
export interface Build {
  shoulders?: number;
  chest?: number;
  waist?: number;
  hips?: number;
  /** Arm and leg thickness. */
  limbs?: number;
  neck?: number;
}

/** Facial structure and features, drawn as fine linework that resolves when zoomed in. */
export interface Face {
  /** Jaw width relative to average: above 1 is square, below 1 tapers to the chin. */
  jaw?: number;
  /** Face length relative to average. */
  length?: number;
  /** Brow pen weight relative to average; 0 hides the brows. */
  brow?: number;
  /** How far the brows sit above the eyes, relative to average (low brows read as intense). */
  browLift?: number;
  eyes?: 'open' | 'narrow' | 'wide' | 'closed';
  nose?: 'straight' | 'broad' | 'small' | 'long';
  mouth?: 'closed' | 'open' | 'smile' | 'sealed' | 'shout';
  /** Lip tint (lipstick), printed under the mouth line. */
  lips?: Tones;
  /** A light screen on the jaw and upper lip: stubble or a shaved beard line. */
  stubble?: Tones;
  /** Cheekbone and nasolabial creases, for lean or older faces. */
  creases?: number;
  /** Ears drawn on the side of the head when it turns. Default true. */
  ears?: boolean;
  /** Ink of the feature lines; defaults to the key ink. */
  ink?: string;
}

export type Layer =
  | 'arm'
  | 'leg'
  | 'skirt'
  | 'torso'
  | 'apron'
  | 'neck'
  | 'collar'
  | 'head'
  | 'hair'
  | 'face'
  | 'front';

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
    out.push([
      cc[0] + u[0] * ca + v[0] * sb,
      cc[1] + u[1] * ca + v[1] * sb,
      cc[2] + u[2] * ca + v[2] * sb,
    ]);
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
  const g = { shoulders: 1, chest: 1, waist: 1, hips: 1, limbs: 1, neck: 1, ...look.build };
  const L = s * g.limbs;
  const jaw = look.face?.jaw ?? 1;
  const long = look.face?.length ?? 1;
  const P: FigurePart[] = [];
  const part = (p: FigurePart) => P.push(p);
  const sleeve = look.top.sleeves ?? 'long';
  const upperMat = sleeve === 'none' ? look.skin : look.top.mat;
  const foreMat = sleeve === 'long' ? look.top.mat : look.skin;
  const coatish = ['longcoat', 'robe', 'housecoat'].includes(look.top.kind);
  const bulk = coatish || look.top.kind === 'hoodie' ? 1.12 : look.top.kind === 'jacket' ? 1.06 : 1;

  for (const k of ['l', 'r'] as const) {
    part({
      name: `${k}thigh`,
      layer: 'leg',
      side: k,
      mat: look.legs,
      rings: [
        ring(J[`${k}Hip`], F[`${k}Thigh`], 0.085 * L * g.hips),
        ring(mix3(J[`${k}Hip`], J[`${k}Kn`], 0.45), F[`${k}Thigh`], 0.075 * L),
        ring(J[`${k}Kn`], F[`${k}Thigh`], 0.055 * L),
      ],
    });
    part({
      name: `${k}shin`,
      layer: 'leg',
      side: k,
      mat: look.legs,
      rings: [
        ring(J[`${k}Kn`], F[`${k}Shin`], 0.056 * L),
        ring(mix3(J[`${k}Kn`], J[`${k}An`], 0.3), F[`${k}Shin`], 0.058 * L),
        ring(J[`${k}An`], F[`${k}Shin`], 0.04 * L),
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
      mat: upperMat,
      rings: [
        // A small cap over the joint rounds the deltoid instead of ending the arm in a block.
        ring(J[`${k}Sh`], F[`${k}Arm`], 0.036 * L * bulk, 0.036 * L * bulk, [0, 0, 0.01 * s]),
        ring(mix3(J[`${k}Sh`], J[`${k}El`], 0.22), F[`${k}Arm`], 0.05 * L * bulk, 0.047 * L * bulk),
        ring(mix3(J[`${k}Sh`], J[`${k}El`], 0.7), F[`${k}Arm`], 0.042 * L * bulk, 0.04 * L * bulk),
        ring(J[`${k}El`], F[`${k}Arm`], 0.037 * L * bulk),
      ],
    });
    part({
      name: `${k}fore`,
      layer: 'arm',
      side: k,
      mat: foreMat,
      rings: [
        ring(J[`${k}El`], F[`${k}Fore`], 0.038 * L * bulk),
        ring(
          mix3(J[`${k}El`], J[`${k}Wr`], 0.3),
          F[`${k}Fore`],
          0.041 * L * bulk,
          0.036 * L * bulk,
        ),
        ring(J[`${k}Wr`], F[`${k}Fore`], 0.03 * L * bulk, 0.026 * L * bulk, [0, 0, 0.025 * s]),
      ],
    });
    const shape = look.hands?.[k] ?? 'open';
    const along = (u: number) => mix3(J[`${k}Wr`], J[`${k}Tip`], u);
    part({
      name: `${k}hand`,
      layer: 'arm',
      side: k,
      bias: 0.5,
      mat: look.skin,
      rings:
        shape === 'open'
          ? [
              ring(J[`${k}Wr`], F[`${k}Hand`], 0.024 * s, 0.016 * s),
              ring(along(0.45), F[`${k}Hand`], 0.036 * s, 0.015 * s),
              ring(along(0.8), F[`${k}Hand`], 0.027 * s, 0.011 * s),
              ring(J[`${k}Tip`], F[`${k}Hand`], 0.012 * s, 0.008 * s),
            ]
          : // Curled fingers make a blunt block about half the hand's length, as deep as it is wide.
            [
              ring(J[`${k}Wr`], F[`${k}Hand`], 0.026 * s, 0.018 * s),
              ring(along(0.32), F[`${k}Hand`], 0.04 * s, 0.026 * s),
              ring(along(0.5), F[`${k}Hand`], 0.036 * s, 0.024 * s, [0, 0.004 * s, 0]),
            ],
    });
    if (shape === 'finger')
      part({
        name: `${k}finger`,
        layer: 'arm',
        side: k,
        bias: 0.55,
        mat: look.skin,
        rings: [
          ring(along(0.45), F[`${k}Hand`], 0.011 * s, 0.01 * s),
          ring(J[`${k}Tip`], F[`${k}Hand`], 0.009 * s, 0.008 * s),
        ],
      });
    // The thumb, on the inside of the hand, reaching forward from the heel of the palm.
    const thumbSide = k === 'r' ? -1 : 1;
    part({
      name: `${k}thumb`,
      layer: 'arm',
      side: k,
      bias: 0.6,
      mat: look.skin,
      rings: [
        ring(J[`${k}Wr`], F[`${k}Hand`], 0.012 * s, 0.012 * s, [
          thumbSide * 0.026 * s,
          0.006 * s,
          -0.03 * s,
        ]),
        ring(J[`${k}Wr`], F[`${k}Hand`], 0.008 * s, 0.008 * s, [
          thumbSide * 0.04 * s,
          0.018 * s,
          -0.08 * s,
        ]),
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
    const flare = look.top.kind === 'jacket' ? 0.17 : look.top.kind === 'robe' ? 0.22 : 0.21;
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
      ring(J.pelvis, F.root, 0.165 * s * bulk * g.hips, 0.11 * s * bulk * g.hips),
      ring(J.waist, F.lower, 0.15 * s * bulk * g.waist, 0.11 * s * bulk * g.waist),
      ring(J.chest, F.upper, 0.18 * s * bulk * g.chest, 0.12 * s * bulk * g.chest),
      // Shoulders slope down from the neck rather than squaring off at the collarbone.
      ring(J.neck, F.upper, 0.185 * s * bulk * g.shoulders, 0.085 * s * bulk * g.chest, [
        0,
        -0.005,
        -0.07 * s,
      ]),
      ring(J.neck, F.upper, 0.12 * s * bulk * g.shoulders, 0.072 * s * bulk, [
        0,
        -0.008,
        -0.022 * s,
      ]),
      ring(J.neck, F.upper, 0.075 * s * g.neck, 0.06 * s, [0, -0.01, 0.0]),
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
      ring(J.neck, F.upper, 0.048 * s * g.neck),
      ring(J.neck, F.head, 0.045 * s * g.neck, 0.045 * s * g.neck, [0, 0.005, 0.09 * s]),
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
  } else if (look.top.collar === 'shirt') {
    // The band stands just clear of the neck, a little higher at the back. It is the shirt's own
    // cloth, so it carries no line: only the folded points are drawn.
    part({
      name: 'collar',
      layer: 'collar',
      bare: true,
      mat: look.top.mat,
      rings: [
        ring(J.neck, F.upper, 0.062 * s, 0.056 * s, [0, -0.006, -0.012 * s]),
        ring(J.neck, F.upper, 0.058 * s, 0.052 * s, [0, -0.014, 0.03 * s]),
      ],
    });
    // The two points fold down over the front, spreading from the knot toward the shoulders.
    const c = (x: number, y: number, z: number): V3 =>
      add(J.neck, apply(F.upper, [x * s, y * s, z * s]));
    for (const side of [-1, 1])
      part({
        name: `collarPoint${side}`,
        layer: 'front',
        bias: 13,
        mat: look.top.mat,
        rings: [
          [
            c(side * 0.006, 0.058, 0.014),
            c(side * 0.064, 0.034, 0.02),
            c(side * 0.046, 0.072, -0.066),
          ],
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
  if (look.top.inner) {
    const f = (x: number, z: number, y = 0.125): V3 =>
      add(J.chest, apply(F.upper, [x * s, y * s, z * s]));
    part({
      name: 'shirt',
      layer: 'front',
      bare: true,
      mat: look.top.inner,
      rings: [[f(-0.055, 0.17, 0.09), f(0.055, 0.17, 0.09), f(0, -0.06)]],
    });
    if (look.top.tie) {
      // Under a jacket only the knot and the top of the tie show in the V. Over a bare shirt
      // the whole tie hangs to the belt: a narrow neck under the knot, then the blade, about
      // 8 cm wide at its point. Below the waist it follows the lower spine, so it bends with him.
      const open = look.top.kind === 'shirt';
      const g = (x: number, z: number, y: number): V3 =>
        add(J.waist, apply(F.lower, [x * s, y * s, z * s]));
      part({
        name: 'tie',
        layer: 'front',
        // Over the collar band and points, under the chin.
        bias: 14,
        bare: true,
        mat: look.top.tie,
        rings: [
          open
            ? [
                // The knot sits in the collar, at the neck, then the tie follows the chest down.
                f(-0.017, 0.145, 0.06),
                f(0.017, 0.145, 0.06),
                f(0.013, 0.09, 0.105),
                g(0.04, -0.05, 0.118),
                g(0, -0.1, 0.12),
                g(-0.04, -0.05, 0.118),
                f(-0.013, 0.09, 0.105),
              ]
            : [
                f(-0.012, 0.15, 0.1),
                f(0.012, 0.15, 0.1),
                f(0.016, -0.02, 0.127),
                f(0, -0.06, 0.128),
                f(-0.016, -0.02, 0.127),
              ],
        ],
      });
    }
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
      ring(H, HF, 0.075 * s * (0.6 + 0.4 * jaw), 0.093 * s, [0, 0.008, -0.04 * s * long]),
      ring(H, HF, 0.048 * s * jaw, 0.045 * s, [0, 0.045 * s, -0.105 * s * long]),
    ],
  });
  const hair = hairRings(look.hair.style, H, HF, s);
  // Every style but a shaved head covers the back of the skull down to the nape.
  if (hair.length) hair.push(ring(H, HF, 0.074 * s, 0.07 * s, [0, -0.03 * s, -0.07 * s]));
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
        ? [0.021, 0.02]
        : look.glasses.kind === 'narrow'
          ? [0.027, 0.013]
          : [0.024, 0.016];
    for (const side of [-1, 1]) {
      // Lenses stand upright on the face, so their ring lies in the head's x-z plane.
      const c = add(H, apply(HF, [side * 0.034 * s, 0.096 * s, 0.004 * s]));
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
      // Combed straight back: flat over the crown, full at the back of the head.
      return [
        r(0.05, 0.06, [0, -0.01, 0.112]),
        r(0.084, 0.095, [0, -0.012, 0.066]),
        r(0.086, 0.078, [0, -0.034, 0.0]),
        r(0.074, 0.05, [0, -0.06, -0.06]),
      ];
    case 'tight':
      // Slicked flat to the skull and gathered at the nape.
      return [
        r(0.048, 0.058, [0, -0.012, 0.106]),
        r(0.083, 0.093, [0, -0.016, 0.055]),
        r(0.08, 0.07, [0, -0.04, -0.03]),
        r(0.028, 0.026, [0, -0.094, -0.06]),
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
    case 'receding':
      // A high forehead: the hairline sits well back from the brow.
      return [
        r(0.05, 0.058, [0, -0.03, 0.11]),
        r(0.084, 0.09, [0, -0.035, 0.06]),
        r(0.083, 0.07, [0, -0.05, -0.02]),
        r(0.068, 0.05, [0, -0.06, -0.06]),
      ];
    case 'tousled':
      return [
        r(0.06, 0.066, [0, -0.002, 0.128]),
        r(0.09, 0.097, [0, -0.012, 0.075]),
        r(0.086, 0.074, [0, -0.04, -0.015]),
        r(0.072, 0.052, [0, -0.06, -0.065]),
      ];
    case 'beehive':
      return [
        r(0.058, 0.066, [0, -0.01, 0.12]),
        r(0.09, 0.098, [0, -0.008, 0.055]),
        r(0.075, 0.07, [0, -0.04, 0.19]),
        r(0.05, 0.05, [0, -0.05, 0.24]),
        r(0.08, 0.068, [0, -0.045, -0.03]),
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
