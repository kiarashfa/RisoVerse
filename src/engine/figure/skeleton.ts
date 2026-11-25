/**
 * The shared skeleton: one set of bones, posed by a flat record of joint angles and
 * solved with forward kinematics. World units are metres, z is up, and an unrotated
 * figure faces +y. All functions here are pure.
 */
import { lerp, smoothstep } from '../math';
import type { V3 } from '../iso/iso';

// ---------- 3D maths ----------
export type M3 = readonly number[];

export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale3 = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
export const mix3 = (a: V3, b: V3, t: number): V3 => [
  lerp(a[0], b[0], t),
  lerp(a[1], b[1], t),
  lerp(a[2], b[2], t),
];
export const dot3 = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const norm3 = (a: V3): V3 => scale3(a, 1 / (Math.hypot(a[0], a[1], a[2]) || 1));

/** Row-major 3x3 product. */
export function mm(A: M3, B: M3): M3 {
  const C = new Array<number>(9);
  for (let r = 0; r < 3; r++)
    for (let c = 0; c < 3; c++)
      C[r * 3 + c] = A[r * 3]! * B[c]! + A[r * 3 + 1]! * B[3 + c]! + A[r * 3 + 2]! * B[6 + c]!;
  return C;
}
export const apply = (A: M3, v: V3): V3 => [
  A[0]! * v[0] + A[1]! * v[1] + A[2]! * v[2],
  A[3]! * v[0] + A[4]! * v[1] + A[5]! * v[2],
  A[6]! * v[0] + A[7]! * v[1] + A[8]! * v[2],
];
export const rotX = (a: number): M3 => {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [1, 0, 0, 0, c, -s, 0, s, c];
};
export const rotY = (a: number): M3 => {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [c, 0, s, 0, 1, 0, -s, 0, c];
};
export const rotZ = (a: number): M3 => {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [c, -s, 0, s, c, 0, 0, 0, 1];
};
export const IDENTITY: M3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const chain = (...ms: M3[]): M3 => ms.reduce((a, b) => mm(a, b));

// ---------- body ----------
/** Bone lengths and heights in metres: an adult of about seven and a half heads. */
export interface Body {
  hipH: number;
  lowerSpine: number;
  upperSpine: number;
  neck: number;
  headR: number;
  shoulderW: number;
  shoulderDrop: number;
  upperArm: number;
  foreArm: number;
  hand: number;
  hipW: number;
  thigh: number;
  shin: number;
  foot: number;
}

export const ADULT: Body = {
  hipH: 0.97,
  lowerSpine: 0.2,
  upperSpine: 0.3,
  neck: 0.09,
  headR: 0.115,
  shoulderW: 0.185,
  shoulderDrop: 0.06,
  upperArm: 0.3,
  foreArm: 0.26,
  hand: 0.17,
  hipW: 0.09,
  thigh: 0.45,
  shin: 0.42,
  foot: 0.2,
};

/** Uniformly scales a body, e.g. for a child or a tall figure. */
export function scaleBody(b: Body, s: number, overrides: Partial<Body> = {}): Body {
  const out = { ...b };
  for (const k of Object.keys(out) as (keyof Body)[]) out[k] = b[k] * s;
  return { ...out, ...overrides };
}

// ---------- poses ----------
const SIDES = ['l', 'r'] as const;
const LIMB = ['Swing', 'Out', 'Twist', 'Elbow', 'Wrist', 'Hip', 'HipOut', 'Knee', 'Ankle'] as const;
type LimbKey = `${(typeof SIDES)[number]}${(typeof LIMB)[number]}`;
const ROOT_KEYS = [
  'yaw',
  'pitch',
  'roll',
  'dz',
  'bend',
  'side',
  'twist',
  'nod',
  'turn',
  'tilt',
  'flutter',
] as const;
export type PoseKey = (typeof ROOT_KEYS)[number] | LimbKey;

/**
 * Joint angles in radians (dz in metres). Positive swing raises an arm forward, out
 * abducts it, elbow and knee flex; pitch leans the whole body forward; bend arches the
 * spine forward; flutter swings loose clothing.
 */
export type Pose = Readonly<Record<PoseKey, number>>;

export const POSE_KEYS: readonly PoseKey[] = [
  ...ROOT_KEYS,
  ...SIDES.flatMap((s) => LIMB.map((l) => `${s}${l}` as LimbKey)),
];

export function pose(p: Partial<Record<PoseKey, number>> = {}): Pose {
  const out = {} as Record<PoseKey, number>;
  for (const k of POSE_KEYS) out[k] = p[k] ?? 0;
  return out;
}

export function lerpPose(a: Pose, b: Pose, t: number): Pose {
  const out = {} as Record<PoseKey, number>;
  for (const k of POSE_KEYS) out[k] = lerp(a[k], b[k], t);
  return out;
}

/** Mirrors a pose left to right (yaw, roll, side and twist flip sign). */
export function mirrorPose(p: Pose): Pose {
  const out = { ...p } as Record<PoseKey, number>;
  for (const l of LIMB) {
    out[`l${l}`] = p[`r${l}`];
    out[`r${l}`] = p[`l${l}`];
  }
  for (const k of ['yaw', 'roll', 'side', 'twist', 'turn', 'tilt'] as const) out[k] = -p[k];
  return out;
}

/** Keyframes over a normalised cycle. */
export interface PoseClip {
  keys: readonly { t: number; pose: Pose }[];
  loop: boolean;
}

/** Samples a clip at phase 0..1 with eased interpolation between neighbouring keys. */
export function sampleClip(clip: PoseClip, phase: number): Pose {
  const keys = clip.keys;
  const first = keys[0];
  if (!first) return pose();
  if (keys.length === 1) return first.pose;
  const t = clip.loop ? ((phase % 1) + 1) % 1 : Math.min(1, Math.max(0, phase));
  for (let i = 0; i < keys.length; i++) {
    const a = keys[i]!;
    const b = keys[i + 1] ?? (clip.loop ? { t: 1 + first.t, pose: first.pose } : a);
    if (t >= a.t && t <= b.t) {
      const span = b.t - a.t || 1;
      return lerpPose(a.pose, b.pose, smoothstep(0, 1, (t - a.t) / span));
    }
  }
  // Before the first key on a loop: wrap from the last key.
  const last = keys[keys.length - 1]!;
  const span = 1 - last.t + first.t || 1;
  return lerpPose(last.pose, first.pose, smoothstep(0, 1, (t + 1 - last.t) / span));
}

// ---------- forward kinematics ----------
export type JointName =
  | 'pelvis'
  | 'waist'
  | 'chest'
  | 'neck'
  | 'head'
  | `${(typeof SIDES)[number]}${'Sh' | 'El' | 'Wr' | 'Tip' | 'Hip' | 'Kn' | 'An' | 'Toe' | 'Heel'}`;
export type FrameName =
  | 'root'
  | 'lower'
  | 'upper'
  | 'head'
  | `${(typeof SIDES)[number]}${'Arm' | 'Fore' | 'Hand' | 'Thigh' | 'Shin' | 'Foot'}`;

export interface Skeleton {
  J: Record<JointName, V3>;
  F: Record<FrameName, M3>;
}

/** Solves joint positions and bone frames. With `ground`, the lowest foot rests on z = 0. */
export function solve(p: Pose, B: Body = ADULT, ground = true): Skeleton {
  const root = chain(rotZ(p.yaw), rotX(-p.pitch), rotY(p.roll));
  const pelvis: V3 = [0, 0, B.hipH + p.dz];
  const seg = chain(rotZ(p.twist / 2), rotX(-p.bend / 2), rotY(p.side / 2));
  const lower = mm(root, seg);
  const waist = add(pelvis, apply(lower, [0, 0, B.lowerSpine]));
  const upper = mm(lower, seg);
  const chest = add(waist, apply(upper, [0, 0, B.upperSpine * 0.55]));
  const neck = add(waist, apply(upper, [0, 0, B.upperSpine]));
  const headF = chain(upper, rotZ(p.turn), rotX(-p.nod), rotY(p.tilt));
  const head = add(neck, apply(headF, [0, 0.012, B.neck + B.headR * 0.85]));
  const J = { pelvis, waist, chest, neck, head } as Record<JointName, V3>;
  const F = { root, lower, upper, head: headF } as Record<FrameName, M3>;
  for (const [s, k] of [
    [1, 'r'],
    [-1, 'l'],
  ] as const) {
    const sh = add(neck, apply(upper, [s * B.shoulderW, 0, -B.shoulderDrop]));
    const arm = chain(
      upper,
      rotX(p[`${k}Swing`]),
      rotY(-s * p[`${k}Out`]),
      rotZ(s * p[`${k}Twist`]),
    );
    const el = add(sh, apply(arm, [0, 0, -B.upperArm]));
    const fore = mm(arm, rotX(p[`${k}Elbow`]));
    const wr = add(el, apply(fore, [0, 0, -B.foreArm]));
    const hand = mm(fore, rotX(p[`${k}Wrist`]));
    const tip = add(wr, apply(hand, [0, 0, -B.hand]));
    const hip = add(pelvis, apply(root, [s * B.hipW, 0, -0.05]));
    const thigh = chain(root, rotX(p[`${k}Hip`]), rotY(-s * p[`${k}HipOut`]));
    const kn = add(hip, apply(thigh, [0, 0, -B.thigh]));
    const shin = mm(thigh, rotX(-p[`${k}Knee`]));
    const an = add(kn, apply(shin, [0, 0, -B.shin]));
    const foot = mm(shin, rotX(p[`${k}Ankle`]));
    J[`${k}Sh`] = sh;
    J[`${k}El`] = el;
    J[`${k}Wr`] = wr;
    J[`${k}Tip`] = tip;
    J[`${k}Hip`] = hip;
    J[`${k}Kn`] = kn;
    J[`${k}An`] = an;
    J[`${k}Toe`] = add(an, apply(foot, [0, B.foot, -0.045]));
    J[`${k}Heel`] = add(an, apply(foot, [0, -0.05, -0.05]));
    F[`${k}Arm`] = arm;
    F[`${k}Fore`] = fore;
    F[`${k}Hand`] = hand;
    F[`${k}Thigh`] = thigh;
    F[`${k}Shin`] = shin;
    F[`${k}Foot`] = foot;
  }
  if (ground) {
    const minZ = Math.min(J.lToe[2], J.rToe[2], J.lHeel[2], J.rHeel[2]);
    for (const k of Object.keys(J) as JointName[]) J[k] = [J[k][0], J[k][1], J[k][2] - minZ];
  }
  return { J, F };
}
