/**
 * Keyframed timelines for moving layers. Keys are given in seconds; each field holds
 * until a later key changes it, and the sampled value eases between neighbouring keys.
 * All functions here are pure.
 */
import type { V3 } from '../iso/iso';
import { lerp, smoothstep } from '../math';
import type { Look } from '../figure/look';
import { place, type Placed } from '../figure/draw';
import { lerpPose, pose as fullPose, type Pose } from '../figure/skeleton';
import type { MotionDef, SceneKit } from '../types';

export type Ease = 'smooth' | 'linear' | 'in' | 'out' | 'step';

const EASES: Record<Ease, (u: number) => number> = {
  smooth: (u) => smoothstep(0, 1, u),
  linear: (u) => u,
  in: (u) => u * u,
  out: (u) => 1 - (1 - u) * (1 - u),
  step: () => 0,
};

/** A value at a moment; `ease` shapes the approach to this key from the one before. */
export interface Key<T> {
  t: number;
  v: T;
  ease?: Ease;
}

/**
 * Samples keys at time t. With `loop`, time wraps and the last key eases back into the
 * first; without, values hold before the first key and after the last.
 */
export function sample<T>(
  keys: readonly Key<T>[],
  t: number,
  mix: (a: T, b: T, u: number) => T,
  loop?: number,
): T {
  const first = keys[0];
  if (!first) throw new Error('A track needs at least one key');
  if (keys.length === 1) return first.v;
  const last = keys[keys.length - 1]!;
  let tt = t;
  if (loop) tt = ((t % loop) + loop) % loop;
  if (tt < first.t) {
    if (!loop) return first.v;
    tt += loop;
  }
  for (let i = 0; i < keys.length; i++) {
    const a = keys[i]!;
    const b = keys[i + 1] ?? (loop ? { ...first, t: first.t + loop } : undefined);
    if (!b) return a.v;
    if (tt <= b.t) {
      const span = b.t - a.t;
      const u = span > 0 ? (tt - a.t) / span : 1;
      return mix(a.v, b.v, EASES[b.ease ?? 'smooth'](Math.min(1, Math.max(0, u))));
    }
  }
  return last.v;
}

export const mixNumber = (a: number, b: number, u: number): number => lerp(a, b, u);
export const mixV3 = (a: V3, b: V3, u: number): V3 => [
  lerp(a[0], b[0], u),
  lerp(a[1], b[1], u),
  lerp(a[2], b[2], u),
];
/** Turns the short way round. */
export const mixAngle = (a: number, b: number, u: number): number => {
  const d = Math.atan2(Math.sin(b - a), Math.cos(b - a));
  return a + d * u;
};
export const mixStep = <T>(a: T, b: T, u: number): T => (u >= 1 ? b : a);

/** One beat of an actor's performance. Any field left out carries over from the key before. */
export interface Beat {
  t: number;
  pose?: Pose;
  /** Feet position in world metres (z is the floor they stand on). */
  at?: V3;
  /** Facing in radians; 0 faces +y. */
  yaw?: number;
  /** Costume or face change, taking effect from this beat. */
  look?: Look;
  ease?: Ease;
}

export interface ActorState {
  pose: Pose;
  at: V3;
  yaw: number;
  look: Look;
}

/** Resolves beats into per-field tracks, filling each field forward (and backward from its first use). */
export function perform(
  look: Look,
  beats: readonly Beat[],
  loop?: number,
): (t: number) => ActorState {
  if (!beats.length) throw new Error('An actor needs at least one beat');
  const fill = <K extends 'pose' | 'at' | 'yaw' | 'look'>(k: K, fallback: NonNullable<Beat[K]>) => {
    const firstSet = beats.find((b) => b[k] !== undefined)?.[k] ?? fallback;
    let cur = firstSet as NonNullable<Beat[K]>;
    return beats.map((b) => {
      if (b[k] !== undefined) cur = b[k] as NonNullable<Beat[K]>;
      return { t: b.t, v: cur, ease: b.ease } as Key<NonNullable<Beat[K]>>;
    });
  };
  const poseKeys = fill('pose', beats.find((b) => b.pose)?.pose as Pose);
  if (!poseKeys[0]?.v) throw new Error('An actor needs a pose');
  const atKeys = fill('at', [0, 0, 0] as V3);
  const yawKeys = fill('yaw', 0);
  const lookKeys = fill('look', look).map((k) => ({ ...k, ease: 'step' as const }));
  return (t) => ({
    pose: sample(poseKeys, t, lerpPose, loop),
    at: sample(atKeys, t, mixV3, loop),
    yaw: sample(yawKeys, t, mixAngle, loop),
    look: sample(lookKeys, t, mixStep, loop),
  });
}

export interface ActorOptions {
  fps?: number;
  /** Seconds the performance takes before it repeats; defaults to the scene loop. */
  period?: number;
  /** When false the figure is not drawn at all: someone out of the room, behind a door. */
  visible?: (t: number) => boolean;
  /** Drawn under the figure in the same layer: a chair seat, the floor under a fall. */
  before?: (kit: SceneKit, t: number, s: ActorState) => void;
  /** Drawn over the figure in the same layer: whatever stands in front of them. */
  after?: (kit: SceneKit, t: number, s: ActorState) => void;
  /**
   * Drawn between the legs and the rest of the body: the table someone sits at, which
   * hides their knees but not their hands.
   */
  between?: (kit: SceneKit, t: number, s: ActorState) => void;
  /**
   * Whatever stands nearer the viewer than this figure at `t`: a lamp hanging in front of
   * them, a chair or another person between them and us. Printed again clipped to the
   * figure's silhouette, so it hides the figure wherever the two overlap, whatever order
   * the layers print in. `lower` is the silhouette of the legs alone, so whatever `between`
   * printed in front of them can be printed again over what the cover added.
   */
  cover?: (kit: SceneKit, t: number, s: ActorState, lower: Path2D) => void;
}

/** A moving layer that performs a figure through its beats. */
export function actor(look: Look, beats: readonly Beat[], opts: ActorOptions = {}): MotionDef {
  const track = new Map<number, (t: number) => ActorState>();
  const loopFor = (kit: SceneKit) => opts.period ?? kit.loop;
  return {
    fps: opts.fps ?? 12,
    ...(opts.period ? { period: opts.period } : {}),
    draw(kit, t) {
      const loop = loopFor(kit);
      let perf = track.get(loop);
      if (!perf) track.set(loop, (perf = perform(look, beats, loop)));
      if (opts.visible && !opts.visible(t)) return;
      const s = perf(t);
      opts.before?.(kit, t, s);
      const silhouette = new Path2D();
      let lower = silhouette;
      if (opts.between) {
        lower = kit.figure(s.at, s.pose, s.look, s.yaw, 'lower');
        silhouette.addPath(lower);
        opts.between(kit, t, s);
        silhouette.addPath(kit.figure(s.at, s.pose, s.look, s.yaw, 'upper'));
      } else silhouette.addPath(kit.figure(s.at, s.pose, s.look, s.yaw));
      opts.after?.(kit, t, s);
      if (opts.cover) kit.print.clip(silhouette, () => opts.cover!(kit, t, s, lower));
    },
  };
}

/** A layer drawn the same at every moment: set pieces that must stand in front of the action. */
export function front(draw: (kit: SceneKit) => void): MotionDef {
  return { fps: 0, draw: (kit) => draw(kit) };
}

/** Progress through a span of the timeline: 0 before `from`, 1 after `to`, eased between. */
export function between(t: number, from: number, to: number, ease: Ease = 'smooth'): number {
  if (t <= from) return 0;
  if (t >= to) return 1;
  return EASES[ease]((t - from) / (to - from));
}

/** The solved, placed skeleton of an actor's state, for attaching props to hands and heads. */
export function placed(kit: SceneKit, s: ActorState): Placed {
  return place(kit.iso, s.at, fullPose({ ...s.pose, yaw: s.pose.yaw + s.yaw }), s.look);
}
