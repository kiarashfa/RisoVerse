/**
 * Staging helpers shared by the Matrix rooms: travel along a path on a gait clip, leaps,
 * rolls, and reprinting nearer people over a figure. Everything returns ordinary beats.
 */
import { CROUCH, WALK } from '@engine/figure/poses';
import {
  pose as fullPose,
  sampleClip,
  solve,
  type Body,
  type Pose,
  type PoseClip,
  type PoseKey,
} from '@engine/figure/skeleton';
import type { V3 } from '@engine/iso/iso';
import type { ActorState, Beat } from '@engine/motion/timeline';
import type { SceneKit } from '@engine/types';

/** Facing that looks from `a` toward `b` (yaw 0 faces +y). */
export const facing = (a: readonly number[], b: readonly number[]): number =>
  Math.atan2(-(b[0]! - a[0]!), b[1]! - a[1]!);

export const mix = (a: V3, b: V3, u: number): V3 => [
  a[0] + (b[0] - a[0]) * u,
  a[1] + (b[1] - a[1]) * u,
  a[2] + (b[2] - a[2]) * u,
];

const LEGS: PoseKey[] = [
  'dz',
  'flutter',
  'lHip',
  'lHipOut',
  'lKnee',
  'lAnkle',
  'rHip',
  'rHipOut',
  'rKnee',
  'rAnkle',
];

/** A pose's body and arms over another pose's legs: walking while holding something. */
export function onLegs(upper: Pose, legs: Pose): Pose {
  const out = { ...upper } as Record<PoseKey, number>;
  for (const k of LEGS) out[k] = legs[k];
  return out;
}

export interface TravelOptions {
  clip?: PoseClip;
  /** Gait cycles per second. */
  rate?: number;
  /** Body and arms held as in this pose while the legs cycle. */
  upper?: Pose;
  /** Walking away from where they face: the legs cycle in reverse. */
  backward?: boolean;
  /** Facing; defaults to the direction of travel. */
  yaw?: number;
}

/** Beats carrying someone from `a` to `b` between t0 and t1, a beat every 0.2 s. */
export function travel(a: V3, b: V3, t0: number, t1: number, o: TravelOptions = {}): Beat[] {
  const clip = o.clip ?? WALK;
  const rate = o.rate ?? 1.6;
  const yaw = o.yaw ?? facing(a, b);
  const out: Beat[] = [];
  const n = Math.max(2, Math.ceil((t1 - t0) / 0.2));
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const t = t0 + (t1 - t0) * u;
    const legs = sampleClip(clip, (o.backward ? -t : t) * rate);
    out.push({
      t,
      pose: o.upper ? onLegs(o.upper, legs) : legs,
      at: mix(a, b, u),
      yaw,
      ease: 'linear',
    });
  }
  return out;
}

/** A ballistic jump from `a` to `b` (z included) in `pose`, a beat every 0.08 s. */
export function leap(
  a: V3,
  b: V3,
  t0: number,
  t1: number,
  p: Pose,
  yaw = facing(a, b),
  g = 9.8,
): Beat[] {
  const T = t1 - t0;
  const vz = (b[2] - a[2] + (g * T * T) / 2) / T;
  const out: Beat[] = [];
  const n = Math.max(3, Math.ceil(T / 0.08));
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const s = T * u;
    out.push({
      t: t0 + s,
      pose: p,
      at: [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + vz * s - (g * s * s) / 2],
      yaw,
      ease: 'linear',
    });
  }
  return out;
}

/** Curled up for a roll: knees to chest, head tucked, arms round the shins. */
export const TUCK: Pose = {
  ...CROUCH,
  bend: 1.2,
  nod: 0.7,
  lSwing: 1.2,
  rSwing: 1.2,
  lElbow: 1.9,
  rElbow: 1.9,
  lHip: 2.2,
  rHip: 2.2,
  lKnee: 2.4,
  rKnee: 2.4,
};

/**
 * A forward roll from `a` to `b` on a surface at their height: the tucked body turns once
 * over, lifted each moment so its lowest point just touches the surface.
 */
export function roll(
  a: V3,
  b: V3,
  t0: number,
  t1: number,
  body?: Body,
  yaw = facing(a, b),
): Beat[] {
  const out: Beat[] = [];
  const n = Math.max(6, Math.ceil((t1 - t0) / 0.06));
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const p: Pose = { ...TUCK, pitch: u * Math.PI * 2 };
    const J = solve(fullPose({ ...p, yaw }), body).J;
    const low = Math.min(...Object.values(J).map((j) => j[2]));
    // Joints sit inside the body volumes: keep the lowest about a limb's girth off the surface.
    const lift = 0.09 - low;
    const at = mix(a, b, u);
    out.push({
      t: t0 + (t1 - t0) * u,
      pose: p,
      at: [at[0], at[1], at[2] + lift],
      yaw,
      ease: 'linear',
    });
  }
  return out;
}

/** Footprint depth toward the viewer: larger is nearer. */
export const depth = (p: readonly number[]): number => p[0]! + p[1]!;

/**
 * For an actor's `cover`: prints again every other performer standing nearer than `at`, so
 * whoever is in front stays in front whatever order the layers print in.
 */
export function nearer(
  kit: SceneKit,
  t: number,
  at: V3,
  others: readonly ((t: number) => ActorState | null)[],
): void {
  for (const track of others) {
    const s = track(t);
    if (s && depth(s.at) > depth(at) + 0.1) kit.figure(s.at, s.pose, s.look, s.yaw);
  }
}
