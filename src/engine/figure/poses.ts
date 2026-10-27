/**
 * A starter library of poses and clips on the shared skeleton. Films add their own;
 * these cover the everyday movements most scenes need. Angles are in radians.
 */
import { pose, type Pose, type PoseClip, type PoseKey } from './skeleton';

type Partial_ = Partial<Record<PoseKey, number>>;

/**
 * Sets ankles so each foot stays level with the ground, given its hip and knee angles
 * and the body's pitch. Explicit ankle values win.
 */
export function planted(p: Partial_): Pose {
  const pitch = p.pitch ?? 0;
  return pose({
    lAnkle: (p.lKnee ?? 0) - (p.lHip ?? 0) - pitch,
    rAnkle: (p.rKnee ?? 0) - (p.rHip ?? 0) - pitch,
    ...p,
  });
}

export const STAND = planted({
  bend: 0.03,
  lSwing: 0.04,
  lOut: 0.1,
  lElbow: 0.16,
  rSwing: -0.03,
  rOut: 0.11,
  rElbow: 0.2,
  lHip: 0.03,
  lHipOut: 0.05,
  lKnee: 0.03,
  rHip: -0.03,
  rHipOut: 0.07,
  rKnee: 0.06,
});

/** Bullet-time lean-back: torso nearly horizontal, knees forward, arms thrown wide. */
export const LEAN_BACK = planted({
  pitch: -0.95,
  dz: -0.3,
  bend: -0.42,
  nod: -0.3,
  lSwing: 0.25,
  lOut: 1.35,
  lElbow: 0.55,
  rSwing: -0.35,
  rOut: 1.15,
  rElbow: 0.75,
  lHip: 0.15,
  lHipOut: 0.12,
  lKnee: 1.5,
  rHip: 0.02,
  rHipOut: 0.1,
  rKnee: 1.3,
  flutter: 0.6,
});

/** Seated upright on a chair-height surface. */
export const SIT = planted({
  bend: 0.08,
  lSwing: 0.35,
  lOut: 0.12,
  lElbow: 0.9,
  rSwing: 0.3,
  rOut: 0.12,
  rElbow: 0.95,
  lHip: 1.52,
  lHipOut: 0.1,
  lKnee: 1.5,
  rHip: 1.5,
  rHipOut: 0.12,
  rKnee: 1.45,
  dz: -0.5,
});

/** Seated at a keyboard, forearms forward. */
export const TYPE: Pose = {
  ...SIT,
  bend: 0.22,
  nod: 0.15,
  lSwing: 0.6,
  lElbow: 1.1,
  rSwing: 0.58,
  rElbow: 1.15,
  lOut: 0.25,
  rOut: 0.25,
  lTwist: 0.4,
  rTwist: 0.4,
};

/** Asleep in a chair: slumped, head dropped to one side. */
export const SLUMP: Pose = {
  ...SIT,
  bend: 0.5,
  nod: 0.6,
  tilt: 0.35,
  lSwing: 0.25,
  lElbow: 0.6,
  rSwing: 0.4,
  rElbow: 1.3,
};

/** Two-handed aim straight ahead. */
export const AIM = planted({
  bend: 0.05,
  twist: 0.12,
  lSwing: 1.45,
  lOut: -0.25,
  lElbow: 0.12,
  rSwing: 1.5,
  rOut: -0.18,
  rElbow: 0.05,
  lHip: 0.25,
  lHipOut: 0.08,
  lKnee: 0.25,
  rHip: -0.25,
  rHipOut: 0.1,
  rKnee: 0.08,
});

export const CROUCH = planted({
  dz: -0.42,
  bend: 0.45,
  nod: -0.2,
  lSwing: 0.5,
  lElbow: 0.9,
  rSwing: 0.4,
  rElbow: 1.0,
  lHip: 1.35,
  lHipOut: 0.25,
  lKnee: 2.0,
  rHip: 1.2,
  rHipOut: 0.25,
  rKnee: 1.9,
});

export const POINT = planted({
  ...STAND,
  rSwing: 1.4,
  rOut: 0.1,
  rElbow: 0.05,
  turn: 0.1,
});

/** Palms open, one in each hand: offering a choice. */
export const OFFER = planted({
  ...SIT,
  bend: 0.15,
  lSwing: 0.75,
  lOut: 0.45,
  lElbow: 0.85,
  lWrist: -0.6,
  rSwing: 0.75,
  rOut: 0.45,
  rElbow: 0.85,
  rWrist: -0.6,
});

const walkKey = (s: 1 | -1, k: number): Pose =>
  planted({
    bend: 0.05,
    lSwing: -0.35 * s,
    rSwing: 0.35 * s,
    lElbow: 0.25 + 0.15 * (s > 0 ? 0 : 1),
    rElbow: 0.25 + 0.15 * (s > 0 ? 1 : 0),
    lOut: 0.08,
    rOut: 0.08,
    lHip: 0.38 * s * k,
    rHip: -0.38 * s * k,
    lKnee: 0.06 + (s * k < 0 ? 0.35 : 0),
    rKnee: 0.06 + (s * k > 0 ? 0.35 : 0),
    flutter: -0.3,
  });

/** A walking cycle; one loop is two steps. */
export const WALK: PoseClip = {
  loop: true,
  keys: [
    { t: 0, pose: walkKey(1, 1) },
    { t: 0.25, pose: { ...walkKey(1, 0), lKnee: 0.45, dz: 0.02 } },
    { t: 0.5, pose: walkKey(-1, 1) },
    { t: 0.75, pose: { ...walkKey(-1, 0), rKnee: 0.45, dz: 0.02 } },
  ],
};

const runKey = (s: 1 | -1): Pose =>
  pose({
    pitch: 0.25,
    bend: 0.1,
    lSwing: -0.9 * s,
    rSwing: 0.9 * s,
    lElbow: 1.5,
    rElbow: 1.5,
    lHip: 0.8 * s,
    rHip: -0.6 * s,
    lKnee: s > 0 ? 0.6 : 1.6,
    rKnee: s > 0 ? 1.6 : 0.6,
    lAnkle: 0.3,
    rAnkle: 0.3,
    dz: 0.05,
    flutter: -0.9,
  });

/** A running cycle. */
export const RUN: PoseClip = {
  loop: true,
  keys: [
    { t: 0, pose: runKey(1) },
    { t: 0.5, pose: runKey(-1) },
  ],
};

export const hold = (p: Pose): PoseClip => ({ loop: true, keys: [{ t: 0, pose: p }] });

/** Standing, leaning in over a table or a seated person, arms reaching forward and down. */
export const LEAN_IN = planted({
  pitch: 0.12,
  bend: 0.45,
  nod: 0.25,
  lSwing: 0.95,
  lOut: 0.18,
  lElbow: 0.3,
  rSwing: 0.85,
  rOut: 0.15,
  rElbow: 0.4,
  lHip: 0.12,
  lHipOut: 0.06,
  lKnee: 0.1,
  rHip: -0.08,
  rHipOut: 0.08,
  rKnee: 0.15,
});

/** Seated upright, hands resting on the thighs. */
export const SIT_STILL: Pose = {
  ...SIT,
  bend: 0.02,
  nod: 0.05,
  lSwing: 0.45,
  rSwing: 0.45,
  lElbow: 0.75,
  rElbow: 0.75,
  lOut: 0.18,
  rOut: 0.18,
};

/** Mid-air leap: front leg reaching, back leg trailing, arms thrown forward. */
export const LEAP = pose({
  pitch: 0.45,
  bend: 0.15,
  nod: -0.25,
  lSwing: 2.1,
  lOut: 0.35,
  lElbow: 0.35,
  rSwing: 0.9,
  rOut: 0.3,
  rElbow: 0.8,
  lHip: 1.15,
  lHipOut: 0.08,
  lKnee: 0.5,
  lAnkle: 0.3,
  rHip: -0.75,
  rHipOut: 0.08,
  rKnee: 1.25,
  rAnkle: 0.5,
  flutter: -1,
});

/** Seated and leaning in to listen, forearms on the knees. */
export const LISTEN: Pose = {
  ...SIT,
  bend: 0.38,
  nod: -0.1,
  lSwing: 0.95,
  lOut: 0.12,
  lElbow: 1.35,
  rSwing: 0.95,
  rOut: 0.12,
  rElbow: 1.35,
  lTwist: 0.3,
  rTwist: 0.3,
};
