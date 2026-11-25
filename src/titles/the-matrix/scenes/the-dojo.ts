import { CROUCH, RUN, STAND } from '@engine/figure/poses';
import { placedJoints } from '@engine/figure/reach';
import { pose, type Pose } from '@engine/figure/skeleton';
import { ellipsePoints, polyPath, type Pt } from '@engine/geom';
import type { Tones } from '@engine/ink/inks';
import type { V3 } from '@engine/iso/iso';
import { lightTones, steppedLight } from '@engine/light/rings';
import { actor, between, perform, type Beat } from '@engine/motion/timeline';
import type { SceneDef, SceneKit } from '@engine/types';
import { MORPHEUS_GI, NEO_GI } from '../figures/cast';
import { BLOCK, GUARD, HOOK, KICK, PUNCH, REEL } from '../lib/moves';
import { rabbitPoints } from '../lib/rabbit';
import { facing, leap, nearer, travel, TUCK } from '../lib/stage';

const W = 6.2;
const D = 4.8;
const H = 4.4;
const LOOP = 20;

const MAT: Tones = { red: 0.34, green: 0.2, black: 0.06 };
const MAT_LIT: Tones = { red: 0.18, green: 0.1 };
const PAPER: Tones = { red: 0.04, green: 0.05 };
const TIMBER: Tones = { red: 0.55, green: 0.42, black: 0.62 };
const TIMBER_LIT: Tones = { red: 0.5, green: 0.4, black: 0.48 };
const REED: Tones = { red: 0.45, green: 0.4, black: 0.3 };
const PLASTER: Tones = { red: 0.28, green: 0.26, black: 0.1 };

/** Posts along the back wall; the screens fill the bays between them. */
const BACK_POSTS = [0.15, 1.65, 3.15, 4.65, 6.1];
/** Under the side gallery, bays along the side wall; the alcove fills the middle one. */
const SIDE_POSTS = [0.15, 1.5, 3.3, 4.7];
const GALLERY = { depth: 0.85, z: 2.5 };
const ALCOVE = { y0: 1.5, y1: 3.3, deep: 0.55, z: 0.22 };

// ---- The fight line across the middle of the mats.
const F0 = [3.6, 2.7] as const;
const AXIS = [0.944, -0.33] as const;
const ACROSS = [0.33, 0.944] as const;
const P = (a: number, b = 0, z = 0): V3 => [
  F0[0] + AXIS[0] * a + ACROSS[0] * b,
  F0[1] + AXIS[1] * a + ACROSS[1] * b,
  z,
];
const NEO_MARK = P(-0.52);
const M_MARK = P(0.52);
const toM = (at: V3) => facing(at, M_MARK);

// ---- Poses.
/** On his back on the mats, arms flung out. */
const DOWN: Pose = pose({ ...REEL, pitch: -1.45, bend: -0.1, nod: 0.3, lKnee: 0.6, rKnee: 0.3 });
/** Up on one knee, head down, breathing hard. */
const KNEEL: Pose = pose({
  ...CROUCH,
  bend: 0.45,
  nod: 0.35,
  lSwing: 0.4,
  lElbow: 0.9,
  rSwing: 0.3,
  rElbow: 0.6,
  lHip: 1.5,
  lKnee: 1.6,
  rHip: 0.2,
  rKnee: 1.9,
  dz: -0.42,
});
const BREATHE: Pose = pose({ ...KNEEL, bend: 0.3, nod: 0.15 });
/** Running up the post, feet on the timber, body leaning back into the room. */
const WALL_RUN: Pose = pose({
  pitch: -0.5,
  bend: 0.25,
  nod: 0.3,
  lSwing: 0.9,
  lElbow: 1.3,
  rSwing: -0.6,
  rElbow: 0.9,
  flutter: 0.4,
});
/** Morpheus at ease: one palm up, fingers curling him back in. */
const BECKON: Pose = pose({
  ...STAND,
  rSwing: 0.9,
  rOut: 0.15,
  rElbow: 1.1,
  rWrist: -0.5,
  rTwist: -0.9,
});
/** The last punch, stopped a hand's breadth short of Morpheus's face. */
const HELD: Pose = pose({ ...PUNCH, bend: 0.15 });
const LEAN_AWAY: Pose = pose({ ...GUARD, bend: -0.2, nod: -0.15 });

// ---- Neo's run: the fall across the mats, the breath, the wall run, the flying kick.
const FALL_TO = P(-1.3, 0.3);
const SLID_TO = P(-1.5, 0.32);
const POST_X = BACK_POSTS[1]!;
/** The face of the post he runs up. */
const POST_FACE = 0.09;
const POST: V3 = [POST_X, 0.75, 0];
const TO_WALL = Math.PI;
const LAND = P(-0.6, -0.4);

/**
 * Where to stand the figure so its leading toe touches the post at height z: pitch turns
 * the body about the pelvis, so the feet land wherever the pose puts them.
 */
function onPost(q: Pose, z: number): V3 {
  const J = placedJoints(q, [0, 0, 0], TO_WALL, NEO_GI.body);
  const toe = Math.min(J.lToe[1], J.rToe[1]);
  const low = Math.min(J.lToe[2], J.rToe[2]);
  return [POST_X, POST_FACE - toe, z - low];
}
const STEP_A: Pose = pose({ ...WALL_RUN, lHip: 1.25, lKnee: 1.3, rHip: 0.2, rKnee: 0.5 });
const STEP_B: Pose = pose({ ...WALL_RUN, lHip: 0.2, lKnee: 0.5, rHip: 1.25, rKnee: 1.3 });
const UP_POST = onPost(STEP_B, 1.5);

/** Height of the pelvis above a grounded pose's lowest foot. */
const pelvisUp = (q: Pose) => placedJoints(q, [0, 0, 0], TO_WALL, NEO_GI.body).pelvis[2];

/**
 * Off the post in a tucked backflip, a full turn in the air, down on his feet. The pelvis
 * flies the arc; each pose is lowered by its own pelvis height, since a figure stands on
 * its lowest foot.
 */
function backflip(from: Pose, a: V3, to: Pose, b: V3, t0: number, t1: number): Beat[] {
  const g = 9.8;
  const T = t1 - t0;
  const za = a[2] + pelvisUp(from);
  const zb = b[2] + pelvisUp(to);
  const vz = (zb - za + (g * T * T) / 2) / T;
  const n = 14;
  return Array.from({ length: n + 1 }, (_, i) => {
    const u = i / n;
    const s = T * u;
    const q = pose({ ...TUCK, pitch: -0.5 - u * (2 * Math.PI - 0.5) });
    return {
      t: t0 + s,
      pose: q,
      at: [
        a[0] + (b[0] - a[0]) * u,
        a[1] + (b[1] - a[1]) * u,
        za + vz * s - (g * s * s) / 2 - pelvisUp(q),
      ] as V3,
      yaw: TO_WALL,
      ease: 'linear' as const,
    };
  });
}

const NEO_BEATS: Beat[] = [
  { t: 0, pose: GUARD, at: NEO_MARK, yaw: toM(NEO_MARK) },
  { t: 0.8, pose: { ...GUARD, bend: 0.2 }, at: P(-0.6, 0.06) },
  { t: 1.6, pose: GUARD, at: P(-0.48) },
  // The flurry: everything blocked.
  { t: 1.9, pose: PUNCH, at: P(-0.44) },
  { t: 2.15, pose: GUARD },
  { t: 2.4, pose: HOOK, at: P(-0.4) },
  { t: 2.65, pose: GUARD },
  { t: 2.9, pose: PUNCH },
  { t: 3.15, pose: GUARD, at: P(-0.36) },
  { t: 3.4, pose: PUNCH },
  { t: 3.62, pose: HOOK },
  { t: 3.9, pose: GUARD },
  { t: 4.4, pose: KICK, at: P(-0.42) },
  { t: 4.8, pose: GUARD },
  // Kicked in the chest: off his feet, down on his back, a slide across the mats.
  { t: 5.25, pose: REEL, at: P(-0.5) },
  ...leap(P(-0.5), [FALL_TO[0], FALL_TO[1], 0.12], 5.3, 5.95, REEL, toM(NEO_MARK)),
  { t: 6.05, pose: DOWN, at: [FALL_TO[0], FALL_TO[1], 0.12] },
  { t: 6.5, pose: DOWN, at: [SLID_TO[0], SLID_TO[1], 0.12], ease: 'out' },
  { t: 7.6, pose: DOWN },
  { t: 8.2, pose: KNEEL, at: SLID_TO },
  { t: 8.7, pose: BREATHE },
  { t: 9.2, pose: KNEEL },
  { t: 9.7, pose: BREATHE },
  { t: 10.2, pose: STAND, at: SLID_TO, yaw: facing(SLID_TO, POST) },
  // Then the run: to the post, two steps up it, and off it at Morpheus.
  ...travel(SLID_TO, POST, 10.4, 11.3, { clip: RUN, rate: 2.6 }),
  { t: 11.4, pose: STEP_A, at: onPost(STEP_A, 0.45), yaw: TO_WALL },
  { t: 11.6, pose: STEP_B, at: onPost(STEP_B, 1.0) },
  { t: 11.8, pose: STEP_B, at: UP_POST },
  ...backflip(STEP_B, UP_POST, CROUCH, LAND, 11.85, 12.75),
  { t: 12.8, pose: CROUCH, at: LAND, yaw: TO_WALL },
  { t: 13.1, pose: CROUCH, yaw: toM(LAND) },
  { t: 13.4, pose: GUARD, at: P(-0.5, -0.2) },
  // Now he keeps up: strike for strike, blocks of his own, and the punch he holds.
  { t: 13.8, pose: PUNCH, at: P(-0.45, -0.1) },
  { t: 14.05, pose: BLOCK },
  { t: 14.35, pose: HOOK },
  { t: 14.6, pose: BLOCK },
  { t: 14.9, pose: PUNCH, at: P(-0.42) },
  { t: 15.15, pose: GUARD },
  { t: 15.5, pose: HELD, at: P(-0.38) },
  { t: 17.3, pose: HELD },
  { t: 17.9, pose: GUARD, at: P(-0.5) },
  { t: 19.2, pose: { ...GUARD, nod: 0.12 }, at: NEO_MARK, yaw: toM(NEO_MARK) },
  { t: LOOP, pose: GUARD },
];

const M_BEATS: Beat[] = [
  { t: 0, pose: GUARD, at: M_MARK, yaw: facing(M_MARK, NEO_MARK) },
  { t: 1.6, pose: GUARD, at: P(0.55) },
  { t: 1.95, pose: BLOCK, at: P(0.6) },
  { t: 2.2, pose: GUARD },
  { t: 2.45, pose: BLOCK, at: P(0.64) },
  { t: 2.95, pose: BLOCK },
  { t: 3.2, pose: GUARD, at: P(0.66) },
  { t: 3.45, pose: BLOCK },
  { t: 3.9, pose: GUARD, at: P(0.68) },
  { t: 4.45, pose: { ...BLOCK, bend: 0.4, dz: -0.12 } },
  { t: 4.85, pose: GUARD },
  { t: 5.25, pose: KICK, at: P(0.62) },
  { t: 5.7, pose: GUARD },
  // While Neo is down: a few slow steps, and the beckoning hand.
  { t: 6.6, pose: STAND, at: P(0.5) },
  ...travel(P(0.5), P(0.1, 0.1), 6.8, 8.0, { yaw: facing(M_MARK, SLID_TO) }),
  { t: 8.3, pose: STAND, at: P(0.1, 0.1), yaw: facing(P(0.1, 0.1), SLID_TO) },
  { t: 9.0, pose: BECKON },
  { t: 10.0, pose: BECKON },
  { t: 10.5, pose: GUARD, yaw: facing(P(0.1, 0.1), POST) },
  // He reads the flying kick and slips it, turning as Neo lands.
  { t: 11.9, pose: GUARD, at: P(0.25, 0.15), yaw: facing(P(0.25, 0.15), UP_POST) },
  { t: 12.5, pose: { ...BLOCK, twist: 0.4 }, at: P(0.3, 0.3) },
  { t: 13.1, pose: GUARD, at: P(0.45, 0.1), yaw: facing(P(0.45, 0.1), LAND) },
  { t: 13.85, pose: BLOCK, at: P(0.48, 0) },
  { t: 14.05, pose: PUNCH },
  { t: 14.4, pose: BLOCK },
  { t: 14.65, pose: HOOK },
  { t: 14.95, pose: BLOCK, yaw: facing(P(0.48), NEO_MARK) },
  { t: 15.2, pose: GUARD },
  { t: 15.55, pose: LEAN_AWAY },
  { t: 17.3, pose: LEAN_AWAY },
  { t: 17.9, pose: STAND },
  { t: 19.2, pose: GUARD, at: M_MARK, yaw: facing(M_MARK, NEO_MARK) },
  { t: LOOP, pose: GUARD },
];
const neoTrack = perform(NEO_GI, NEO_BEATS, LOOP);
const mTrack = perform(MORPHEUS_GI, M_BEATS, LOOP);

// ---- Set pieces.
/** A run of shoji on a wall plane: paper with a fine lattice, framed in timber. */
function shoji(
  kit: SceneKit,
  at: (a: number, z: number) => Pt,
  a0: number,
  a1: number,
  z0: number,
  z1: number,
) {
  kit.face([at(a0, z0), at(a1, z0), at(a1, z1), at(a0, z1)], PAPER, { outline: 0.5 });
  const cols = Math.max(2, Math.round((a1 - a0) / 0.26));
  const rows = Math.max(2, Math.round((z1 - z0) / 0.3));
  for (let i = 1; i < cols; i++) {
    const a = a0 + ((a1 - a0) * i) / cols;
    kit.line([at(a, z0), at(a, z1)], i % 3 === 0 ? 0.45 : 0.25, { amp: 0, taper: 0 });
  }
  for (let j = 1; j < rows; j++) {
    const z = z0 + ((z1 - z0) * j) / rows;
    kit.line([at(a0, z), at(a1, z)], 0.25, { amp: 0, taper: 0 });
  }
  // The sliding frames meet in the middle of each bay.
  kit.line([at((a0 + a1) / 2, z0), at((a0 + a1) / 2, z1)], 0.9, { amp: 0, taper: 0 });
}

/** Reed blinds: brown with fine vertical splints and two tie cords. */
function sudare(
  kit: SceneKit,
  at: (a: number, z: number) => Pt,
  a0: number,
  a1: number,
  z0: number,
  z1: number,
) {
  kit.face([at(a0, z0), at(a1, z0), at(a1, z1), at(a0, z1)], REED, { outline: 0.4 });
  for (let a = a0 + 0.05; a < a1; a += 0.07)
    kit.line([at(a, z0), at(a, z1)], 0.18, { amp: 0.05, taper: 0 });
  for (const f of [0.3, 0.7]) {
    const a = a0 + (a1 - a0) * f;
    kit.line([at(a, z1), at(a, z0 + 0.1)], 0.5, { amp: 0, ink: 'red' });
  }
}

/** A hanging scroll of brushed characters on a wall plane, top at z1. */
function scroll(
  kit: SceneKit,
  at: (a: number, z: number) => Pt,
  a: number,
  z1: number,
  seed: number,
  rabbit = false,
) {
  const w = 0.34;
  const h = 1.15;
  kit.face(
    [
      at(a - w / 2 - 0.03, z1 - h - 0.06),
      at(a + w / 2 + 0.03, z1 - h - 0.06),
      at(a + w / 2 + 0.03, z1),
      at(a - w / 2 - 0.03, z1),
    ],
    { red: 0.3, green: 0.2, black: 0.2 },
    { outline: 0.4 },
  );
  kit.face(
    [
      at(a - w / 2, z1 - h),
      at(a + w / 2, z1 - h),
      at(a + w / 2, z1 - 0.12),
      at(a - w / 2, z1 - 0.12),
    ],
    { red: 0.05, green: 0.08 },
    { outline: 0.3 },
  );
  // Three characters down the middle, a few heavy strokes each.
  for (let c = 0; c < 3; c++) {
    const zc = z1 - 0.32 - c * 0.3;
    for (let s = 0; s < 4; s++) {
      const r = ((seed * 31 + c * 7 + s * 13) % 17) / 17;
      const dx = (r - 0.5) * 0.14;
      const horiz = (s + c + seed) % 2 === 0;
      kit.line(
        horiz
          ? [
              at(a - 0.08 + dx * 0.3, zc + 0.08 - s * 0.05),
              at(a + 0.08 + dx * 0.3, zc + 0.06 - s * 0.05),
            ]
          : [at(a + dx, zc + 0.1), at(a + dx * 0.8, zc - 0.1)],
        horiz ? 0.9 : 1.1,
        { amp: 0.2, taper: 0.6 },
      );
    }
  }
  if (rabbit) {
    // The seal at the foot of the scroll: a red square with the rabbit cut out of it.
    const z0 = z1 - h + 0.04;
    const seal = [
      at(a + 0.04, z0),
      at(a + 0.13, z0),
      at(a + 0.13, z0 + 0.09),
      at(a + 0.04, z0 + 0.09),
    ];
    kit.face(seal, { red: 0.9 }, { outline: 0 });
    const pts = rabbitPoints(0, 0, 1).map(([u, v]) =>
      at(a + 0.05 + u * 0.07, z0 + 0.08 - v * 0.07),
    );
    kit.print.erase(polyPath(pts));
  }
}

/** Dust kicked up off the mats where someone lands. */
function dust(kit: SceneKit, at: V3, u: number) {
  if (u <= 0 || u >= 1) return;
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.4;
    const r = 0.15 + u * 0.45;
    const [x, y] = kit.iso.p(
      at[0] + Math.cos(a) * r,
      at[1] + Math.sin(a) * r,
      0.05 + u * 0.15 * ((i % 3) + 1),
    );
    kit.print.ink(polyPath(ellipsePoints(x, y, 1.4 * (1 - u), 0.9 * (1 - u), 7)), 'red', 0.45);
  }
}

/**
 * The dojo program as the film built it: a tall timber hall, tatami from wall to wall, shoji
 * glowing on two sides, a gallery hung with reed blinds over the alcove of scrolls and staffs.
 * Neo throws everything at Morpheus and Morpheus blocks it all, kicks him down the mats, and
 * waits while he breathes; Neo runs up a post and comes off it flying, and the last punch stops
 * short of Morpheus's face. The rabbit is cut into the red seal on a scroll.
 */
export const theDojo: SceneDef = {
  id: 'the-dojo',
  room: { w: W, d: D, h: H },
  k: 44,
  seed: 1701,
  loop: LOOP,
  poster: 3.4,
  draw(kit) {
    const { iso, print } = kit;
    const t = 0.16;
    // ---- Shell: slab, floor, both walls and their cut tops.
    kit.face([iso.p(-t, D, -0.4), iso.p(W, D, -0.4), iso.p(W, D, 0), iso.p(-t, D, 0)], {
      red: 0.5,
      green: 0.42,
      black: 0.5,
    });
    kit.face([iso.p(W, -t, -0.4), iso.p(W, D, -0.4), iso.p(W, D, 0), iso.p(W, -t, 0)], {
      red: 0.5,
      green: 0.45,
      black: 0.65,
    });
    const floorPts = iso.floor(0, 0, W, D);
    kit.face(floorPts, MAT);
    const floor = polyPath(floorPts);
    const backAt = (x: number, z: number) => iso.p(x, 0, z);
    const sideAt = (y: number, z: number) => iso.p(0, y, z);
    kit.face(iso.wallX(0, 0, W, 0, H), TIMBER);
    kit.face(iso.wallY(0, 0, D, 0, H), { ...TIMBER, black: 0.7 });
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
      red: 0.5,
      green: 0.45,
      black: 0.65,
    });
    kit.face([iso.p(-t, D, 0), iso.p(0, D, 0), iso.p(0, D, H), iso.p(-t, D, H)], {
      red: 0.5,
      green: 0.42,
      black: 0.5,
    });

    // Daylight from the screens falls in soft bands across the mats.
    steppedLight(
      print,
      3,
      (i) => [
        iso.p(0.9 + i * 0.3, 0.2, 0),
        iso.p(W - 0.2, 0.2, 0),
        iso.p(W - 0.4 - i * 0.3, 3.4 - i * 0.6, 0),
        iso.p(1.6 + i * 0.5, 4.0 - i * 0.6, 0),
      ],
      (i, n) => lightTones(MAT, MAT_LIT, (i + 1) / n),
      { knockout: true, clip: floor, seed: kit.seed() },
    );
    // ---- Tatami: two-to-one mats in a running bond, edged in dark cloth, the weave faint.
    for (let x = 0.15; x < W; x += 0.3)
      kit.line([iso.p(x, 0.02, 0.003), iso.p(x, D - 0.02, 0.003)], 0.12, {
        amp: 0,
        taper: 0,
        ink: 'red',
      });
    let row = 0;
    for (let y = 0; y < D - 0.01; y += 0.9, row++)
      for (let x = row % 2 ? -0.9 : 0; x < W - 0.01; x += 1.8) {
        const x0 = Math.max(0, x);
        const x1 = Math.min(W, x + 1.8);
        const y1 = Math.min(D, y + 0.9);
        for (const [a, b] of [
          [iso.p(x0, y + 0.025, 0.003), iso.p(x1, y + 0.025, 0.003)],
          [iso.p(x0, y1 - 0.025, 0.003), iso.p(x1, y1 - 0.025, 0.003)],
        ] as const)
          kit.line([a, b], 1.0, { amp: 0, taper: 0, ink: 'black' });
        kit.line([iso.p(x1, y, 0.003), iso.p(x1, y1, 0.003)], 0.4, { amp: 0, taper: 0 });
      }

    // ---- Back wall: tall shoji between the posts, a beam, reed panels, clerestory screens.
    for (let i = 0; i < BACK_POSTS.length - 1; i++) {
      const a0 = BACK_POSTS[i]! + 0.07;
      const a1 = BACK_POSTS[i + 1]! - 0.07;
      kit.face([backAt(a0, 0), backAt(a1, 0), backAt(a1, 0.15), backAt(a0, 0.15)], TIMBER_LIT, {
        outline: 0.4,
      });
      shoji(kit, backAt, a0, a1, 0.15, 2.3);
      sudare(kit, backAt, a0 + 0.05, a1 - 0.05, 2.55, 3.35);
      shoji(kit, backAt, a0, a1, 3.5, 4.12);
    }
    for (const [z0, z1] of [
      [2.3, 2.5],
      [3.35, 3.5],
      [4.12, 4.4],
    ] as const)
      kit.face([backAt(0, z0), backAt(W, z0), backAt(W, z1), backAt(0, z1)], TIMBER, {
        outline: 0.5,
      });
    for (const x of BACK_POSTS)
      kit.box(x - 0.07, 0, 0, x + 0.07, 0.08, H, TIMBER, { outline: 0.5 });

    // ---- Side wall: screens either side of the alcove, the alcove itself, and above it all
    // the gallery with its blinds.
    for (const [a0, a1] of [
      [0.22, ALCOVE.y0 - 0.07],
      [ALCOVE.y1 + 0.07, D - 0.1],
    ] as const)
      shoji(kit, sideAt, a0, a1, 0.15, 2.3);
    // The alcove: a raised dark floor, a plaster back, scrolls, a rack of staffs and swords.
    kit.box(0, ALCOVE.y0, 0, ALCOVE.deep, ALCOVE.y1, ALCOVE.z, {
      top: { red: 0.45, green: 0.35, black: 0.45 },
      left: TIMBER,
      right: TIMBER_LIT,
    });
    kit.face(
      [
        sideAt(ALCOVE.y0, ALCOVE.z),
        sideAt(ALCOVE.y1, ALCOVE.z),
        sideAt(ALCOVE.y1, 2.3),
        sideAt(ALCOVE.y0, 2.3),
      ],
      PLASTER,
      { outline: 0.4 },
    );
    scroll(kit, sideAt, 2.0, 2.15, 3, true);
    scroll(kit, sideAt, 2.75, 2.15, 8);
    // A low lacquer cabinet with a lamp, as in the corner of the set.
    kit.box(
      0.05,
      1.6,
      ALCOVE.z,
      0.4,
      1.85,
      ALCOVE.z + 0.45,
      {
        top: { red: 0.7, black: 0.6 },
        left: { red: 0.6, black: 0.75 },
        right: { red: 0.6, black: 0.85 },
      },
      { outline: 0.5 },
    );
    kit.box(
      0.17,
      1.68,
      ALCOVE.z + 0.45,
      0.27,
      1.78,
      ALCOVE.z + 0.75,
      { red: 0.15, green: 0.12 },
      { outline: 0.4 },
    );
    // The weapons stand: staffs and two swords racked against the plaster.
    const rackY = 3.05;
    kit.box(0.05, rackY - 0.25, ALCOVE.z, 0.32, rackY + 0.18, ALCOVE.z + 0.08, TIMBER, {
      outline: 0.4,
    });
    for (let i = 0; i < 5; i++) {
      const y = rackY - 0.2 + i * 0.08;
      kit.line([iso.p(0.2, y, ALCOVE.z + 0.08), iso.p(0.04, y + 0.02, ALCOVE.z + 1.85)], 1.0, {
        amp: 0,
        taper: 0.2,
      });
    }
    kit.box(0.02, rackY - 0.3, ALCOVE.z + 0.9, 0.12, rackY + 0.2, ALCOVE.z + 0.96, TIMBER, {
      outline: 0.3,
    });
    for (const dz of [1.05, 1.25])
      kit.line(
        [iso.p(0.1, rackY - 0.35, ALCOVE.z + dz), iso.p(0.1, rackY + 0.25, ALCOVE.z + dz + 0.04)],
        0.9,
        { amp: 0, taper: 0.5, ink: 'black' },
      );
    // The gallery above: blinds and clerestory on the wall, then its floor, rail and posts.
    for (let i = 0; i < SIDE_POSTS.length - 1; i++) {
      sudare(kit, sideAt, SIDE_POSTS[i]! + 0.1, SIDE_POSTS[i + 1]! - 0.1, GALLERY.z + 0.15, 3.35);
      shoji(kit, sideAt, SIDE_POSTS[i]! + 0.07, SIDE_POSTS[i + 1]! - 0.07, 3.5, 4.12);
    }
    for (const [z0, z1] of [
      [2.3, GALLERY.z],
      [3.35, 3.5],
      [4.12, 4.4],
    ] as const)
      kit.face(
        [sideAt(0, z0), sideAt(D, z0), sideAt(D, z1), sideAt(0, z1)],
        { ...TIMBER, black: 0.7 },
        { outline: 0.5 },
      );
    kit.box(
      0,
      0,
      GALLERY.z - 0.12,
      GALLERY.depth,
      D,
      GALLERY.z,
      { top: TIMBER_LIT, left: TIMBER, right: { ...TIMBER, black: 0.75 } },
      { outline: 0.5 },
    );
    for (const y of SIDE_POSTS) {
      kit.box(
        GALLERY.depth - 0.07,
        y - 0.06,
        0,
        GALLERY.depth + 0.05,
        y + 0.06,
        GALLERY.z + 0.9,
        TIMBER,
        {
          outline: 0.45,
        },
      );
    }
    // The gallery rail: a top rail and a mid rail with close balusters.
    for (const z of [GALLERY.z + 0.45, GALLERY.z + 0.88])
      kit.box(GALLERY.depth - 0.03, 0, z, GALLERY.depth + 0.03, D, z + 0.05, TIMBER, {
        outline: 0.35,
      });
    for (let y = 0.1; y < D; y += 0.12)
      kit.line(
        [iso.p(GALLERY.depth, y, GALLERY.z), iso.p(GALLERY.depth, y, GALLERY.z + 0.45)],
        0.35,
        {
          amp: 0,
          taper: 0,
        },
      );
  },
  motion: [
    // Dust where Neo comes down: off the kick, and off the flying kick.
    {
      fps: 12,
      draw(kit, t) {
        dust(kit, [FALL_TO[0], FALL_TO[1], 0], between(t, 5.95, 6.9, 'linear'));
        dust(kit, LAND, between(t, 12.8, 13.6, 'linear'));
      },
    },
    actor(MORPHEUS_GI, M_BEATS, {
      fps: 16,
      cover: (kit, t, s) => nearer(kit, t, s.at, [neoTrack]),
    }),
    actor(NEO_GI, NEO_BEATS, { fps: 16, cover: (kit, t, s) => nearer(kit, t, s.at, [mTrack]) }),
  ],
};
