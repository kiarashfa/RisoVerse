/**
 * Reaching and fitting: bends a pose until it meets targets in the room. A plain
 * coordinate descent over a few angles is enough for the handful of keyframes a scene
 * needs, and keeps the result a normal pose that clips can blend.
 */
import type { V3 } from '../iso/iso';
import {
  ADULT,
  pose as fullPose,
  solve,
  type Body,
  type Pose,
  type PoseKey,
  type Skeleton,
} from './skeleton';

export interface ReachOptions {
  body?: Body;
  /** Where the feet are, and the facing, as for a placed figure. */
  at: V3;
  yaw?: number;
  /** Which joint to bring to the target: the fingertips or the palm. */
  joint?: 'tip' | 'palm';
  /** Let the spine lean in to help. */
  lean?: boolean;
  /** A tabletop the arm rests on: the elbow is kept just above this height. */
  surface?: number;
}

/** Joints in room coordinates for a pose placed at `at` facing `yaw`. */
export function placedJoints(q: Pose, at: V3, yaw = 0, body: Body = ADULT): Skeleton['J'] {
  const J = solve(fullPose({ ...q, yaw: q.yaw + yaw }), body).J;
  for (const k of Object.keys(J) as (keyof typeof J)[]) {
    const j = J[k];
    J[k] = [j[0] + at[0], j[1] + at[1], j[2] + at[2]];
  }
  return J;
}

/** Hard limits that keep a fitted pose inside what a body can do. */
const LIMITS: Partial<Record<PoseKey, readonly [number, number]>> = {
  lElbow: [0, 2.6],
  rElbow: [0, 2.6],
};

/**
 * Returns `p` with `keys` adjusted to lower `cost` as far as a coordinate descent can.
 * Elbows only bend one way; `limits` adds more bounds.
 */
export function fit(
  p: Pose,
  keys: readonly PoseKey[],
  cost: (q: Pose) => number,
  limits: Partial<Record<PoseKey, readonly [number, number]>> = {},
): Pose {
  const bounds = { ...LIMITS, ...limits };
  let best = { ...p } as Record<PoseKey, number>;
  let e = cost(best);
  for (let step = 0.4; step > 0.004; step *= 0.6)
    for (let pass = 0; pass < 6; pass++) {
      let moved = false;
      for (const k of keys)
        for (const d of [step, -step]) {
          const q = { ...best, [k]: best[k] + d };
          const b = bounds[k];
          if (b && (q[k] < b[0] || q[k] > b[1])) continue;
          const qe = cost(q);
          if (qe < e) {
            best = q;
            e = qe;
            moved = true;
          }
        }
      if (!moved) break;
    }
  return best;
}

/** Returns `p` with one arm bent so its hand reaches `target`, as nearly as it can. */
export function reach(p: Pose, side: 'l' | 'r', target: V3, o: ReachOptions): Pose {
  const keys: PoseKey[] = [`${side}Swing`, `${side}Out`, `${side}Elbow`, `${side}Twist`];
  if (o.lean) keys.push('bend', 'twist');
  const joints = (q: Pose) => placedJoints(q, o.at, o.yaw, o.body);
  return fit(p, keys, (q) => {
    const J = joints(q);
    const w = J[`${side}Wr`];
    const t = J[`${side}Tip`];
    const h: V3 =
      o.joint === 'palm' ? [(w[0] + t[0]) / 2, (w[1] + t[1]) / 2, (w[2] + t[2]) / 2] : t;
    const miss = Math.hypot(h[0] - target[0], h[1] - target[1], h[2] - target[2]);
    if (o.surface === undefined) return miss;
    // Elbows may not sink through the surface or hover above it.
    const ez = J[`${side}El`][2];
    return (
      miss + 2 * Math.max(0, o.surface + 0.02 - ez) + 1.5 * Math.max(0, ez - (o.surface + 0.07))
    );
  });
}
