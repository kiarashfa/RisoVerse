import { CROUCH, LEAP, RUN, STAND } from '@engine/figure/poses';
import { placedJoints } from '@engine/figure/reach';
import { pose, type Pose } from '@engine/figure/skeleton';
import { ellipsePoints, polyPath, type Pt } from '@engine/geom';
import type { Tones } from '@engine/ink/inks';
import type { V3 } from '@engine/iso/iso';
import { lightTones, steppedLight } from '@engine/light/rings';
import { actor, between, perform, type Beat } from '@engine/motion/timeline';
import type { SceneDef, SceneKit } from '@engine/types';
import { NEO_RED_PILL, SMITH } from '../figures/cast';
import { BLOCK, GUARD, HOOK, KICK, PUNCH, REEL } from '../lib/moves';
import { whiteRabbit } from '../lib/rabbit';
import { facing, leap, nearer, travel, TUCK } from '../lib/stage';

const W = 6.6;
const D = 4.6;
const H = 3.8;
const LOOP = 22;

/** The track bed runs along the back wall; the platform stands a metre above it. */
const EDGE = 1.7;
const PZ = 1.0;
const RAIL_Y = [0.55, 1.15] as const;

const TILE: Tones = { green: 0.5, blue: 0.2, black: 0.18 };
const TILE_DIRTY: Tones = { green: 0.5, red: 0.15, black: 0.32 };
const CONCRETE: Tones = { green: 0.25, red: 0.12, black: 0.2 };
const BED: Tones = { black: 0.55, red: 0.2, green: 0.2 };
const CAR: Tones = { black: 0.12, blue: 0.1, green: 0.04 };
const CAR_DARK: Tones = { black: 0.28, blue: 0.14, green: 0.06 };

// ---- The train: three cars, timed by where its nose is along the track.
const CAR_L = 4.2;
const CARS = 3;
const TRAIN_Y = [0.25, 1.45] as const;
const TRAIN_IN = 13.2;
const STOP = [15.0, 19.0] as const;
const HEAD_STOP = W + 3.2;
/** Where the nose of the train is at t, or null before it comes and after it has gone. */
function headAt(t: number): number | null {
  if (t < TRAIN_IN) return null;
  if (t < STOP[0]) {
    // In fast, braking hard to stand at the platform.
    const u = (t - TRAIN_IN) / (STOP[0] - TRAIN_IN);
    return HEAD_STOP * (1 - (1 - u) * (1 - u));
  }
  if (t < STOP[1]) return HEAD_STOP;
  const s = t - STOP[1];
  const head = HEAD_STOP + 2.2 * s * s;
  return head - CAR_L * CARS > W ? null : head;
}

// ---- Marks.
const N0: V3 = [1.7, 2.9, PZ];
const S0: V3 = [4.95, 2.75, PZ];
const MID = [3.3, 2.82] as const;
const N_FIGHT: V3 = [MID[0] - 0.45, MID[1] + 0.02, PZ];
const S_FIGHT: V3 = [MID[0] + 0.45, MID[1] - 0.02, PZ];
const N_DOWN: V3 = [2.1, 3.3, PZ + 0.12];
const PIT_N: V3 = [2.7, 0.85, 0];
const PIT_S: V3 = [3.05, 0.95, 0];
const N_LAND: V3 = [2.3, 2.35, PZ];
const DOOR_X = 4.6;
const S_DOOR: V3 = [DOOR_X, 1.55, PZ];
const toS = (a: V3) => facing(a, S0);
const toN = (a: V3) => facing(a, N0);

const DOWN: Pose = pose({ ...REEL, pitch: -1.5, bend: -0.1, nod: 0.35, lKnee: 0.7, rKnee: 0.4 });
const HAULED: Pose = pose({ ...REEL, bend: 0.3, nod: 0.2, lKnee: 0.5, rKnee: 0.6, dz: -0.2 });
/** On his knees on the sleepers, an arm locked round his throat from behind. */
const KNELT: Pose = pose({
  ...CROUCH,
  bend: 0.2,
  nod: -0.2,
  lHip: 0.2,
  rHip: 0.2,
  lKnee: 1.7,
  rKnee: 1.7,
  lAnkle: 1.2,
  rAnkle: 1.2,
  lSwing: 1.2,
  rSwing: 1.2,
  lElbow: 1.6,
  rElbow: 1.6,
  dz: -0.55,
});
const HEADLOCK: Pose = pose({
  ...STAND,
  bend: 0.35,
  lSwing: 1.2,
  lOut: -0.3,
  lElbow: 1.7,
  rSwing: 1.0,
  rOut: -0.1,
  rElbow: 1.9,
  lHip: 0.3,
  lKnee: 0.4,
  rHip: 0.1,
  rKnee: 0.3,
});
const NECK_ROLL: Pose = pose({ ...STAND, tilt: 0.35, nod: 0.1 });

const pelvisUp = (q: Pose, yaw: number) =>
  placedJoints(q, [0, 0, 0], yaw, NEO_RED_PILL.body).pelvis[2];
/** Out of the pit in a backflip: the pelvis flies the arc, the body turns once over. */
function flipOut(a: V3, b: V3, t0: number, t1: number, yaw: number): Beat[] {
  const g = 9.8;
  const T = t1 - t0;
  const za = a[2] + pelvisUp(KNELT, yaw);
  const zb = b[2] + pelvisUp(CROUCH, yaw);
  const vz = (zb - za + (g * T * T) / 2) / T;
  return Array.from({ length: 13 }, (_, i) => {
    const u = i / 12;
    const s = T * u;
    const q = pose({ ...TUCK, pitch: -u * Math.PI * 2 });
    return {
      t: t0 + s,
      pose: q,
      at: [
        a[0] + (b[0] - a[0]) * u,
        a[1] + (b[1] - a[1]) * u,
        za + vz * s - (g * s * s) / 2 - pelvisUp(q, yaw),
      ] as V3,
      yaw,
      ease: 'linear' as const,
    };
  });
}

const neoBeats: Beat[] = [
  { t: 0, pose: GUARD, at: N0, yaw: toS(N0) },
  { t: 1.4, pose: { ...GUARD, bend: 0.25 } },
  ...travel(N0, [MID[0] - 0.9, MID[1], PZ], 2.2, 3.1, { clip: RUN, rate: 2.4 }),
  // The clash in mid-air.
  ...leap([MID[0] - 0.9, MID[1], PZ], N_FIGHT, 3.1, 3.75, LEAP, toS(N0)),
  { t: 3.95, pose: GUARD, at: N_FIGHT },
  { t: 4.25, pose: PUNCH },
  { t: 4.5, pose: BLOCK },
  { t: 4.8, pose: HOOK },
  { t: 5.1, pose: GUARD },
  { t: 5.4, pose: KICK },
  { t: 5.8, pose: BLOCK },
  { t: 6.2, pose: PUNCH },
  { t: 6.5, pose: BLOCK },
  { t: 7.0, pose: GUARD },
  // Smith's blow sends him down the platform on his back.
  { t: 7.35, pose: REEL, at: [N_FIGHT[0] - 0.1, N_FIGHT[1] + 0.05, PZ] },
  ...leap([N_FIGHT[0] - 0.1, N_FIGHT[1] + 0.05, PZ], N_DOWN, 7.4, 7.95, REEL, toS(N0)),
  { t: 8.05, pose: DOWN, at: N_DOWN },
  { t: 9.3, pose: DOWN },
  // Hauled up by the collar and thrown down onto the tracks.
  { t: 9.8, pose: HAULED, at: [2.4, 2.75, PZ] },
  { t: 10.2, pose: HAULED, at: [2.5, 2.2, PZ + 0.1] },
  ...leap([2.5, 2.2, PZ + 0.1], PIT_N, 10.25, 10.85, REEL, facing(PIT_N, [2.5, 2.2])),
  { t: 11.1, pose: KNELT, at: PIT_N, yaw: facing(PIT_N, [2.5, 2.2]) },
  { t: 12.6, pose: { ...KNELT, nod: -0.4 } },
  ...flipOut(PIT_N, N_LAND, 13.0, 13.75, facing(PIT_N, [2.5, 2.2])),
  { t: 13.95, pose: CROUCH, at: N_LAND },
  { t: 14.6, pose: STAND, yaw: facing(N_LAND, [3.4, 1.0]) },
  { t: 17.0, pose: STAND, yaw: facing(N_LAND, S_DOOR) },
  { t: 18.0, pose: GUARD },
  ...travel(N_LAND, N0, 19.0, 20.4, { backward: true, yaw: facing(N_LAND, S_DOOR), upper: GUARD }),
  { t: 21.0, pose: GUARD, at: N0, yaw: toS(N0) },
  { t: LOOP, pose: GUARD },
];
/** Smith on the platform: before the throw, and again once he steps off the train. */
const smithBeats: Beat[] = [
  { t: 0, pose: STAND, at: S0, yaw: toN(S0) },
  { t: 0.8, pose: NECK_ROLL },
  { t: 1.6, pose: STAND },
  { t: 2.0, pose: GUARD },
  ...travel(S0, [MID[0] + 0.9, MID[1], PZ], 2.2, 3.1, { clip: RUN, rate: 2.4 }),
  ...leap([MID[0] + 0.9, MID[1], PZ], S_FIGHT, 3.1, 3.75, LEAP, toN(S0)),
  { t: 3.95, pose: GUARD, at: S_FIGHT },
  { t: 4.25, pose: BLOCK },
  { t: 4.5, pose: PUNCH },
  { t: 4.8, pose: BLOCK },
  { t: 5.1, pose: GUARD },
  { t: 5.4, pose: BLOCK },
  { t: 5.8, pose: HOOK },
  { t: 6.2, pose: BLOCK },
  { t: 6.5, pose: PUNCH },
  { t: 7.0, pose: GUARD },
  { t: 7.3, pose: PUNCH },
  { t: 7.7, pose: GUARD },
  ...travel(S_FIGHT, [2.8, 2.95, PZ], 8.2, 9.3, { yaw: facing(S_FIGHT, N_DOWN) }),
  { t: 9.8, pose: HEADLOCK, at: [2.85, 2.6, PZ], yaw: facing([2.85, 2.6], [2.5, 2.2]) },
  { t: 10.3, pose: GUARD },
  // Off the train again, in a new body, settling his tie.
  { t: 17.0, pose: STAND, at: S_DOOR, yaw: facing(S_DOOR, N_LAND) },
  { t: 17.6, pose: NECK_ROLL },
  ...travel(S_DOOR, S0, 18.2, 19.6, { yaw: facing(S_DOOR, S0) }),
  { t: 20.0, pose: STAND, at: S0, yaw: toN(S0) },
  { t: LOOP, pose: STAND },
];
const smithOnPlatform = (t: number) => t < 10.45 || t > 16.9;
/** Smith in the pit with Neo in a headlock, until the train takes him. */
const pitBeats: Beat[] = [
  { t: 10.3, pose: GUARD, at: [2.85, 2.6, PZ], yaw: facing([2.85, 2.6], PIT_S) },
  ...leap([2.85, 2.6, PZ], PIT_S, 10.4, 10.95, CROUCH),
  { t: 11.2, pose: HEADLOCK, at: PIT_S, yaw: facing(PIT_S, PIT_N) },
  { t: 12.9, pose: HEADLOCK },
  { t: 13.3, pose: { ...HEADLOCK, bend: 0.1, nod: -0.3 }, yaw: facing(PIT_S, [1.0, 0.95]) },
];
const smithPit = (t: number) => t >= 10.45 && t < 13.6;
const neoTrack = perform(NEO_RED_PILL, neoBeats, LOOP);
const smithTrack = perform(SMITH, smithBeats, LOOP);

/** The platform block and its edge, which hide whatever stands down in the pit behind it. */
function platform(kit: SceneKit): void {
  const { iso } = kit;
  kit.box(
    0,
    EDGE,
    0,
    W,
    D,
    PZ,
    { top: CONCRETE, left: TILE_DIRTY, right: TILE_DIRTY },
    { outline: 0.6 },
  );
  // The pale safety strip along the edge, and the slabs of the floor.
  kit.face(
    iso.floor(0, EDGE, W, EDGE + 0.22, PZ + 0.002),
    { green: 0.1, red: 0.08 },
    { outline: 0.3 },
  );
  for (let x = 0.75; x < W; x += 0.75)
    kit.line([iso.p(x, EDGE + 0.22, PZ + 0.003), iso.p(x, D, PZ + 0.003)], 0.25, {
      amp: 0,
      taper: 0,
    });
  for (let k = 0; k < 18; k++) {
    const x = ((k * 37) % 63) / 10;
    const y = EDGE + 0.4 + ((k * 23) % 25) / 10;
    const [px, py] = iso.p(x, Math.min(D - 0.1, y), PZ + 0.004);
    kit.print.ink(polyPath(ellipsePoints(px, py, 1.6, 0.8, 8)), 'black', 0.3);
  }
}

/** What stands on the platform: pools of lamplight, the two columns and their lamps, a bench, a bin. */
function dressing(kit: SceneKit): void {
  const { iso, print } = kit;
  // Pools of light under the lamps.
  for (const x of [1.0, 5.6])
    steppedLight(
      print,
      2,
      (i) => ellipsePoints(...iso.p(x + 0.4, 2.6, PZ), 44 - i * 16, 22 - i * 8, 24),
      (i, n) => lightTones(CONCRETE, { green: 0.1, red: 0.04 }, (i + 1) / n),
      { knockout: true, seed: kit.seed() },
    );
  // ---- Two columns near the edge, each with a lamp; a bench; a bin.
  for (const x of [0.75, 5.85]) {
    kit.box(
      x - 0.2,
      2.05,
      PZ,
      x + 0.2,
      2.45,
      H,
      { top: { black: 1 }, left: TILE_DIRTY, right: { ...TILE_DIRTY, black: 0.45 } },
      { outline: 0.6 },
    );
    kit.box(x + 0.2, 2.2, PZ + 2.0, x + 0.35, 2.3, PZ + 2.25, { black: 0.6 }, { outline: 0.3 });
    const [lx, ly] = iso.p(x + 0.3, 2.25, PZ + 2.0);
    print.erase(polyPath(ellipsePoints(lx, ly, 2.4, 1.4, 10)));
  }
  kit.box(
    5.0,
    3.95,
    PZ,
    6.2,
    4.35,
    PZ + 0.45,
    { top: { red: 0.4, green: 0.3, black: 0.3 }, left: { black: 0.5 }, right: { black: 0.6 } },
    { outline: 0.5 },
  );
  kit.box(0.35, 4.05, PZ, 0.7, 4.4, PZ + 0.75, { black: 0.45, green: 0.2 }, { outline: 0.5 });
}

/**
 * A stainless subway car between x0 and x1 (already clipped to the station): a black skirt
 * over two bogies, fluted lower panels, a dark band of windows, paired sliding doors, a
 * bevelled roof with vents, bellows at the gangway, and the cab front on the leading car.
 */
function car(kit: SceneKit, x0: number, x1: number, carStart: number, nose: boolean): void {
  if (x1 - x0 < 0.02) return;
  const { iso } = kit;
  const [y0, y1] = TRAIN_Y;
  const inCar = (a: number, b: number) => [Math.max(a, x0), Math.min(b, x1)] as const;
  const SKIRT: Tones = { black: 0.8, blue: 0.15 };
  const GLASS: Tones = { black: 0.7, blue: 0.3, green: 0.1 };
  // Bogies and wheels under the skirt.
  for (const bx of [carStart + 0.55, carStart + CAR_L - 0.85]) {
    const [a, b] = inCar(bx, bx + 0.5);
    if (b - a < 0.02) continue;
    kit.box(a, y0 + 0.2, 0.12, b, y1 - 0.15, 0.42, { black: 0.85 }, { outline: 0.4 });
    for (const wx of [bx + 0.1, bx + 0.4])
      if (wx > x0 && wx < x1)
        kit.face(
          iso.circle([wx, y1 - 0.14, 0.24], 0.13, 'xz', 14),
          { black: 0.6, red: 0.15 },
          { outline: 0.4 },
        );
  }
  kit.box(x0, y0 + 0.08, 0.42, x1, y1 - 0.06, 0.62, SKIRT, { outline: 0.4 });
  // The body and its bevelled roof.
  kit.box(x0, y0, 0.62, x1, y1, 2.7, { top: CAR, left: CAR, right: CAR_DARK }, { outline: 0.6 });
  kit.face(
    [
      iso.p(x0, y1, 2.7),
      iso.p(x1, y1, 2.7),
      iso.p(x1, y1 - 0.22, 2.95),
      iso.p(x0, y1 - 0.22, 2.95),
    ],
    { black: 0.1, blue: 0.08 },
    { outline: 0.5 },
  );
  kit.box(
    x0,
    y0,
    2.7,
    x1,
    y1 - 0.22,
    2.95,
    { top: { black: 0.22, blue: 0.1 }, left: CAR, right: CAR_DARK },
    { outline: 0.5 },
  );
  for (const vx of [carStart + 1.0, carStart + 2.9]) {
    const [a, b] = inCar(vx, vx + 0.5);
    if (b - a > 0.02)
      kit.box(
        a,
        y0 + 0.35,
        2.95,
        b,
        y1 - 0.45,
        3.06,
        { black: 0.35, blue: 0.1 },
        { outline: 0.35 },
      );
  }
  const yf = y1 + 0.002;
  // Fluting on the lower panels and a rub rail.
  for (let fx = carStart + 0.04; fx < carStart + CAR_L; fx += 0.07)
    if (fx > x0 && fx < x1)
      kit.line([iso.p(fx, yf, 0.66), iso.p(fx, yf, 1.32)], 0.18, { amp: 0, taper: 0 });
  kit.line([iso.p(x0, yf, 1.36), iso.p(x1, yf, 1.36)], 0.8, { amp: 0, taper: 0 });
  // The window band between the doors, and the two pairs of doors.
  const doors = [carStart + 0.75, carStart + CAR_L - 1.55];
  for (let k = 0; k < 4; k++) {
    const wa = [carStart + 0.12, carStart + 1.68, carStart + 2.22, carStart + CAR_L - 0.7][k]!;
    const [a, b] = inCar(wa, wa + (k === 1 || k === 2 ? 0.45 : 0.5));
    if (b - a < 0.03) continue;
    kit.face(
      [iso.p(b, yf, 1.55), iso.p(a, yf, 1.55), iso.p(a, yf, 2.32), iso.p(b, yf, 2.32)],
      GLASS,
      {
        outline: 0.45,
      },
    );
    kit.line(
      [iso.p(a + 0.02, yf + 0.001, 2.25), iso.p(Math.min(b, a + 0.25), yf + 0.001, 1.65)],
      0.3,
      {
        amp: 0,
        taper: 0.5,
        ink: 'blue',
      },
    );
  }
  for (const dx of doors) {
    const [a, b] = inCar(dx, dx + 0.8);
    if (b - a < 0.03) continue;
    kit.face(
      [
        iso.p(b, yf + 0.001, 0.62),
        iso.p(a, yf + 0.001, 0.62),
        iso.p(a, yf + 0.001, 2.42),
        iso.p(b, yf + 0.001, 2.42),
      ],
      { black: 0.2, blue: 0.12 },
      { outline: 0.55 },
    );
    const mid = dx + 0.4;
    if (mid > x0 && mid < x1)
      kit.line([iso.p(mid, yf + 0.002, 0.62), iso.p(mid, yf + 0.002, 2.42)], 0.7, {
        amp: 0,
        taper: 0,
        ink: 'black',
      });
    for (const [wa, wb] of [
      [dx + 0.08, dx + 0.32],
      [dx + 0.48, dx + 0.72],
    ] as const) {
      const [c, d] = inCar(wa, wb);
      if (d - c > 0.02)
        kit.face(
          [
            iso.p(d, yf + 0.002, 1.6),
            iso.p(c, yf + 0.002, 1.6),
            iso.p(c, yf + 0.002, 2.3),
            iso.p(d, yf + 0.002, 2.3),
          ],
          GLASS,
          { outline: 0.35 },
        );
    }
  }
  // Car number and the route light over the first door.
  const nx = carStart + 1.2;
  if (nx > x0 && nx < x1) {
    const [px, py] = iso.p(nx, yf, 2.52);
    kit.print.fill(polyPath(ellipsePoints(px, py, 1.1, 1.1, 8)), { red: 0.9 });
  }
  // Bellows to the next car behind.
  if (carStart > x0 - 0.2 && carStart >= 0)
    kit.box(
      Math.max(0, carStart - 0.15),
      y0 + 0.2,
      0.7,
      carStart,
      y1 - 0.2,
      2.5,
      { black: 0.85 },
      { outline: 0.3 },
    );
  if (!nose) return;
  // The cab end: storm door between two windows, headlights and marker lights below.
  const xn = x1 + 0.002;
  const cab = (ya: number, yb: number, za: number, zb: number, tone: Tones, w = 0.4) =>
    kit.face([iso.p(xn, ya, za), iso.p(xn, yb, za), iso.p(xn, yb, zb), iso.p(xn, ya, zb)], tone, {
      outline: w,
    });
  cab(y0 + 0.42, y1 - 0.42, 0.62, 2.45, { black: 0.25, blue: 0.12 }, 0.5);
  cab(y0 + 0.5, y1 - 0.5, 1.6, 2.3, GLASS);
  cab(y0 + 0.08, y0 + 0.36, 1.6, 2.3, GLASS);
  cab(y1 - 0.36, y1 - 0.08, 1.6, 2.3, GLASS);
  cab(y0 + 0.1, y0 + 0.36, 2.5, 2.62, { black: 0.85 }, 0.3);
  for (const y of [y0 + 0.2, y1 - 0.2]) {
    const [hx, hy] = iso.p(xn, y, 1.0);
    kit.print.erase(polyPath(ellipsePoints(hx, hy, 2.0, 2.0, 10)));
    kit.line([...ellipsePoints(hx, hy, 2.0, 2.0, 10), [hx + 2.0, hy]], 0.3, { amp: 0, taper: 0 });
    const [mx, my] = iso.p(xn, y, 1.3);
    kit.print.fill(polyPath(ellipsePoints(mx, my, 0.8, 0.8, 8)), { red: 0.9 });
  }
  // The route number in its lit box.
  const [rx, ry] = iso.p(xn, y0 + 0.23, 2.56);
  kit.line(
    [
      [rx - 0.5, ry - 1.2],
      [rx + 0.5, ry - 1.2],
      [rx, ry],
      [rx + 0.5, ry + 0.6],
      [rx - 0.5, ry + 1.2],
    ],
    0.4,
    { amp: 0, taper: 0, ink: 'green' },
  );
}

/**
 * The subway station after the phone call: grimy green tile, graffiti over the lit poster
 * panels across the tracks, a lamp on each column. Neo and Smith run at each other and meet in
 * the air, trade blows, and Smith throws Neo down onto the tracks and holds him there as the
 * train comes in; Neo flips out, the train takes Smith, and when it stops Smith steps off it
 * in another body. The rabbit is sprayed among the graffiti.
 */
export const theSubway: SceneDef = {
  id: 'the-subway',
  room: { w: W, d: D, h: H },
  k: 44,
  seed: 2001,
  loop: LOOP,
  poster: 12.2,
  draw(kit) {
    const { iso, print } = kit;
    const t = 0.16;
    kit.face([iso.p(-t, D, -0.4), iso.p(W, D, -0.4), iso.p(W, D, 0), iso.p(-t, D, 0)], TILE_DIRTY);
    kit.face([iso.p(W, -t, -0.4), iso.p(W, D, -0.4), iso.p(W, D, 0), iso.p(W, -t, 0)], {
      ...TILE_DIRTY,
      black: 0.5,
    });
    // ---- The track bed: ballast, sleepers, the running rails and the third rail.
    kit.face(iso.floor(0, 0, W, EDGE), BED);
    for (let x = 0.1; x < W; x += 0.32)
      kit.box(
        x,
        0.35,
        0,
        x + 0.16,
        1.35,
        0.06,
        { red: 0.4, green: 0.3, black: 0.5 },
        { outline: 0.3 },
      );
    for (const y of RAIL_Y)
      kit.box(0, y - 0.03, 0.06, W, y + 0.03, 0.14, { black: 0.55, blue: 0.2 }, { outline: 0.35 });
    kit.box(0, 0.12, 0.05, W, 0.2, 0.2, { black: 0.4, red: 0.2 }, { outline: 0.3 });
    // ---- Back wall across the tracks: tile, a band of colour, lit posters under graffiti.
    kit.face(iso.wallX(0, 0, W, 0, H), TILE);
    for (let x = 0.15; x < W; x += 0.15)
      kit.line([iso.p(x, 0.002, 0), iso.p(x, 0.002, H)], 0.12, { amp: 0, taper: 0 });
    for (let z = 0.15; z < H; z += 0.15)
      kit.line([iso.p(0, 0.002, z), iso.p(W, 0.002, z)], 0.12, { amp: 0, taper: 0 });
    kit.face(
      [iso.p(0, 0.003, 2.9), iso.p(W, 0.003, 2.9), iso.p(W, 0.003, 3.1), iso.p(0, 0.003, 3.1)],
      { green: 0.8, black: 0.3 },
      { outline: 0.3 },
    );
    for (let i = 0; i < 4; i++) {
      const x0 = 0.5 + i * 1.6;
      kit.face(
        [
          iso.p(x0, 0.004, 1.2),
          iso.p(x0 + 1.2, 0.004, 1.2),
          iso.p(x0 + 1.2, 0.004, 2.1),
          iso.p(x0, 0.004, 2.1),
        ],
        i % 2 ? { red: 0.3, green: 0.1 } : { blue: 0.25, green: 0.15 },
        { outline: 0.7 },
      );
      // Lettering and a figure on each poster, scrawled over with tags.
      kit.line([iso.p(x0 + 0.15, 0.005, 1.95), iso.p(x0 + 0.8, 0.005, 1.95)], 1.1, {
        amp: 0,
        taper: 0,
        ink: 'black',
      });
      kit.face(
        ellipsePoints(...iso.p(x0 + 0.85, 0.005, 1.55), 4, 5, 10),
        { red: 0.5, black: 0.1 },
        { outline: 0.3 },
      );
      for (let k = 0; k < 4; k++) {
        const pts: Pt[] = [];
        for (let j = 0; j < 7; j++)
          pts.push(
            iso.p(x0 - 0.1 + k * 0.32 + j * 0.06, 0.006, 1.0 + ((j * 7 + k * 3 + i) % 5) * 0.12),
          );
        kit.line(pts, 0.5, { amp: 0.25, taper: 0.4, ink: k % 2 ? 'red' : 'blue' });
      }
    }
    // The platform number.
    const [nx, ny] = iso.p(2.6, 0.006, 2.5);
    kit.face(ellipsePoints(nx, ny, 5, 5, 16), { black: 0.85 }, { outline: 0.4 });
    kit.line(
      [
        [nx - 1.5, ny - 2.5],
        [nx + 1.5, ny - 2.5],
        [nx, ny - 0.3],
        [nx + 1.5, ny + 0.8],
        [nx - 1.5, ny + 2.4],
      ],
      0.7,
      { amp: 0, taper: 0, ink: 'green' },
    );
    // The rabbit, sprayed in white among the tags.
    const [rx, ry] = iso.p(4.35, 0.007, 1.05);
    whiteRabbit(print, rx - 3, ry - 6, 6, { seed: 21 });
    // ---- Side wall: the tunnel mouth over the tracks, tile above the platform, the payphone.
    kit.face(iso.wallY(0, 0, D, 0, H), { ...TILE, black: 0.3 });
    kit.face(
      [
        iso.p(0.003, 0.1, 0),
        iso.p(0.003, EDGE - 0.1, 0),
        iso.p(0.003, EDGE - 0.1, 3.1),
        iso.p(0.003, 0.1, 3.1),
      ],
      { black: 0.92 },
      { outline: 0.6 },
    );
    for (let z = 0.15; z < H; z += 0.15)
      kit.line([iso.p(0.002, EDGE, z), iso.p(0.002, D, z)], 0.12, { amp: 0, taper: 0 });
    kit.box(0, 3.4, PZ + 0.9, 0.22, 3.75, PZ + 1.55, { black: 0.55, blue: 0.2 }, { outline: 0.5 });
    kit.line([iso.p(0.23, 3.5, PZ + 1.4), iso.p(0.3, 3.55, PZ + 1.0)], 0.5, { amp: 0.1 });
    kit.face(
      [iso.p(-t, -t, H), iso.p(W, -t, H), iso.p(W, 0, H), iso.p(0, 0, H)],
      { black: 1 },
      { outline: 0.8 },
    );
    kit.face(
      [iso.p(-t, -t, H), iso.p(0, 0, H), iso.p(0, D, H), iso.p(-t, D, H)],
      { black: 1 },
      { outline: 0.8 },
    );
    kit.face([iso.p(W, -t, 0), iso.p(W, 0, 0), iso.p(W, 0, H), iso.p(W, -t, H)], {
      ...TILE_DIRTY,
      black: 0.5,
    });
    kit.face([iso.p(-t, D, 0), iso.p(0, D, 0), iso.p(0, D, H), iso.p(-t, D, H)], TILE_DIRTY);
    platform(kit);
    dressing(kit);
  },
  motion: [
    // The flickering fluorescent tube over the tracks, and the train's light in the tunnel.
    {
      fps: 8,
      period: 4,
      draw(kit, t) {
        const { iso, print } = kit;
        const on = !(t > 1.1 && t < 1.25) && !(t > 1.4 && t < 1.5) && !(t > 3.2 && t < 3.3);
        const a = iso.p(3.4, 0.08, 3.4);
        const b = iso.p(5.2, 0.08, 3.4);
        kit.line([a, b], 2.4, { amp: 0, taper: 0, ink: 'black' });
        if (on) kit.line([a, b], 1.2, { amp: 0, taper: 0, ink: 'green' });
        void print;
      },
    },
    {
      fps: 10,
      draw(kit, t) {
        const glow = between(t, 12.0, 13.2);
        if (glow <= 0 || t > 13.4) return;
        const { iso, print } = kit;
        const [cx, cy] = iso.p(0.01, EDGE / 2, 1.0);
        print.erase(polyPath(ellipsePoints(cx, cy, 3 + glow * 6, 3 + glow * 7, 14)));
        print.ink(polyPath(ellipsePoints(cx, cy, 2 + glow * 3, 2 + glow * 4, 12)), 'green', 0.3);
      },
    },
    // Smith down in the pit with Neo, until the train takes him.
    actor(SMITH, pitBeats, {
      visible: smithPit,
      after: (kit) => {
        platform(kit);
        dressing(kit);
      },
    }),
    // The train, and the platform edge over its wheels.
    {
      fps: 12,
      draw(kit, t) {
        const head = headAt(t);
        if (head === null) return;
        for (let i = 0; i < CARS; i++) {
          const x1 = head - i * CAR_L;
          const x0 = x1 - CAR_L + 0.15;
          // Each car is drawn from where it starts, so its doors stay put as it moves.
          car(kit, Math.max(0, x0), Math.min(W, x1), x0, i === 0 && x1 <= W);
        }
        platform(kit);
        dressing(kit);
      },
    },
    actor(SMITH, smithBeats, {
      visible: smithOnPlatform,
      cover: (kit, t, s) => nearer(kit, t, s.at, [neoTrack]),
    }),
    actor(NEO_RED_PILL, neoBeats, {
      after: (kit, _t, s) => {
        if (s.at[1] >= EDGE) return;
        platform(kit);
        dressing(kit);
      },
      cover: (kit, t, s) =>
        nearer(kit, t, s.at, [(tt) => (smithOnPlatform(tt) ? smithTrack(tt) : null)]),
    }),
    // Newspaper blowing down the platform in the draught.
    {
      fps: 10,
      draw(kit, t) {
        const { iso } = kit;
        for (let k = 0; k < 3; k++) {
          const u = ((t / LOOP) * 2 + k / 3) % 1;
          const x = W - u * (W + 0.5) + 0.2;
          if (x < 0.1 || x > W - 0.1) continue;
          const y = 3.5 + k * 0.3 + Math.sin(u * 9 + k) * 0.15;
          const z = PZ + 0.03 + Math.abs(Math.sin(u * 14 + k * 2)) * 0.25;
          const sp = Math.sin(u * 20 + k) * 0.12;
          kit.face(
            [
              iso.p(x - 0.15, y - sp, z),
              iso.p(x + 0.15, y + sp, z + 0.05),
              iso.p(x + 0.18, y + 0.2 + sp, z),
              iso.p(x - 0.12, y + 0.2, z + 0.03),
            ],
            { black: 0.08 },
            { outline: 0.35 },
          );
        }
      },
    },
  ],
};
