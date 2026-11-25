/**
 * Fighting, flying and dancing on the shared skeleton, for the Matrix rooms. Angles are in
 * radians; see `Pose` for what each key does.
 */
import { planted, STAND } from '@engine/figure/poses';
import { mirrorPose, pose, type Pose, type PoseClip } from '@engine/figure/skeleton';

/** Fists up, weight low and forward. */
export const GUARD = planted({
  dz: -0.05,
  bend: 0.12,
  lSwing: 1.1,
  lOut: 0.25,
  lElbow: 2.0,
  rSwing: 0.9,
  rOut: 0.25,
  rElbow: 2.1,
  lHip: 0.35,
  lKnee: 0.4,
  rHip: -0.2,
  rKnee: 0.3,
  lHipOut: 0.1,
  rHipOut: 0.12,
});
/** A straight right, the shoulder turned into it. */
export const PUNCH = planted({
  ...GUARD,
  twist: 0.4,
  rSwing: 1.55,
  rOut: 0.1,
  rElbow: 0.05,
  lElbow: 2.2,
});
/** A left hook. */
export const HOOK = planted({ ...GUARD, twist: -0.45, lSwing: 1.45, lOut: 0.75, lElbow: 1.2 });
/** A high front kick off the back leg, arms out for balance. */
export const KICK = planted({
  bend: -0.25,
  side: 0.1,
  lSwing: 0.6,
  lOut: 0.8,
  lElbow: 1.2,
  rSwing: 0.7,
  rOut: 0.6,
  rElbow: 1.4,
  lHip: 0.1,
  lKnee: 0.25,
  rHip: 1.55,
  rKnee: 0.15,
  rAnkle: -0.4,
});
/** Forearms crossed in front of the face. */
export const BLOCK = planted({
  ...GUARD,
  bend: 0.2,
  lSwing: 1.5,
  lOut: -0.25,
  lElbow: 1.5,
  rSwing: 1.45,
  rOut: -0.3,
  rElbow: 1.55,
});
/** Knocked back, arms flung out. */
export const REEL = planted({
  bend: -0.35,
  nod: -0.3,
  lSwing: 0.9,
  lOut: 1.2,
  lElbow: 0.5,
  rSwing: 0.7,
  rOut: 1.3,
  rElbow: 0.4,
  lHip: 0.35,
  lKnee: 0.5,
  rHip: -0.1,
  rKnee: 0.2,
  flutter: 0.6,
});
/** Flying: flat out, one fist driving forward, coat streaming. */
export const FLY = pose({
  pitch: 1.4,
  nod: -0.9,
  rSwing: 3.0,
  rOut: 0.05,
  rElbow: 0.05,
  lSwing: 0.2,
  lOut: 0.25,
  lElbow: 0.3,
  lHip: 0.05,
  rHip: -0.05,
  lKnee: 0.15,
  rKnee: 0.2,
  flutter: -1,
});
/** One palm raised toward what is coming, the other arm low. */
export const HALT = planted({
  ...STAND,
  bend: -0.05,
  rSwing: 1.55,
  rOut: 0.15,
  rElbow: 0.1,
  rWrist: -1.2,
});
/** Two-handed aim, both arms straight out. */
export const TWO_GUNS = planted({
  ...STAND,
  lSwing: 1.5,
  lOut: 0.45,
  lElbow: 0.05,
  rSwing: 1.5,
  rOut: 0.45,
  rElbow: 0.05,
  lHip: 0.3,
  lKnee: 0.3,
  rHip: -0.25,
  rKnee: 0.12,
});

const danceKey = (s: 1 | -1, up: number): Pose =>
  planted({
    dz: -0.04 * up,
    bend: 0.1,
    side: 0.12 * s,
    twist: 0.25 * s,
    nod: -0.2 * up,
    lSwing: s > 0 ? 2.6 : 0.8,
    lOut: 0.5,
    lElbow: s > 0 ? 0.4 : 1.6,
    rSwing: s > 0 ? 0.8 : 2.6,
    rOut: 0.5,
    rElbow: s > 0 ? 1.6 : 0.4,
    lHip: s > 0 ? 0.35 : 0.05,
    lKnee: s > 0 ? 0.6 : 0.2,
    rHip: s > 0 ? 0.05 : 0.35,
    rKnee: s > 0 ? 0.2 : 0.6,
  });

/** A stomping, swaying dance; one loop is two beats. */
export const DANCE: PoseClip = {
  loop: true,
  keys: [
    { t: 0, pose: danceKey(1, 1) },
    { t: 0.25, pose: danceKey(1, 0) },
    { t: 0.5, pose: danceKey(-1, 1) },
    { t: 0.75, pose: danceKey(-1, 0) },
  ],
};
/** The same dance from the other foot, so neighbours do not move in step. */
export const DANCE_B: PoseClip = {
  loop: true,
  keys: DANCE.keys.map((k) => ({ t: k.t, pose: mirrorPose(k.pose) })),
};
