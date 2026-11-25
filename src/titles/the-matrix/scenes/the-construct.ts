import { SIT, STAND } from '@engine/figure/poses';
import { reach } from '@engine/figure/reach';
import { pose, type Pose } from '@engine/figure/skeleton';
import { ellipsePoints, polyPath, type Pt } from '@engine/geom';
import type { Tones } from '@engine/ink/inks';
import type { V3 } from '@engine/iso/iso';
import { actor, between, placed, type ActorState } from '@engine/motion/timeline';
import type { SceneDef, SceneKit } from '@engine/types';
import { MORPHEUS_SUIT, NEO_CONSTRUCT } from '../figures/cast';
import { quadMap, rbox, turned, wingChair } from '../lib/props';
import { whiteRabbit } from '../lib/rabbit';
import { facing, travel } from '../lib/stage';

const W = 4.2;
const D = 3.6;
const LOOP = 22;

/** Toward the viewer, and toward the right of the page. */
const FWD = [Math.SQRT1_2, Math.SQRT1_2] as const;
const RIGHT = [Math.SQRT1_2, -Math.SQRT1_2] as const;
const C = [2.1, 1.75] as const;
const off = (r: number, f: number, z = 0): V3 => [
  C[0] + RIGHT[0] * r + FWD[0] * f,
  C[1] + RIGHT[1] * r + FWD[1] * f,
  z,
];

/**
 * As in the widest still: the two wing chairs side by side, facing out of the white and
 * turned a little toward each other, the old Radiola set between and just behind them.
 */
const TOWARD_US = -Math.PI / 4;
const M_CHAIR = off(-1.0, 0);
const N_CHAIR = off(1.0, 0);
const M_YAW = TOWARD_US - 0.28;
const N_YAW = TOWARD_US + 0.28;
const TV_AT = off(0, -0.35);
/** The set is turned to the right so its screen shows; the chairs sit to either side of it. */
const TV_YAW = TOWARD_US - 0.62;
const TV = { w: 0.62, d: 0.46, legs: 0.5, h: 0.56 };
const SIDE_TABLE = off(-1.78, -0.15);

const LEATHER: Tones = { red: 0.85, blue: 0.12, black: 0.12 };
const WOOD: Tones = { red: 0.55, green: 0.55, black: 0.62 };
const chairOpts = {
  leather: LEATHER,
  wood: WOOD,
  tufts: ['+y'] as const,
  tuft: 0.95,
  // Facing us, only the arms come between the sitter and the viewer.
  inFront: (name: string) => name.startsWith('arm'),
};

/** Remote clicks: city, the rabbit, the ruined world; then off. */
const CLICKS = [7.4, 10.2, 13.0, 17.6];
/** The battery held up between finger and thumb. */
const BATTERY = [15.0, 16.9] as const;
/** The racks of the loading program rush in from the white and away again. */
const RACKS = [17.4, 18.0, 20.6, 21.2] as const;

// ---- Poses.
/** Standing easy, fingertips together in front of the belt. */
const STEEPLE_STAND: Pose = pose({
  ...STAND,
  lSwing: 0.45,
  lOut: -0.05,
  lElbow: 1.25,
  lTwist: 0.6,
  rSwing: 0.45,
  rOut: -0.05,
  rElbow: 1.25,
  rTwist: 0.6,
});
/** Seated, hands folded on the lap. */
const SEATED: Pose = pose({
  ...SIT,
  bend: 0.0,
  lSwing: 0.5,
  rSwing: 0.5,
  lElbow: 1.1,
  rElbow: 1.05,
  lOut: -0.05,
  rOut: -0.05,
});
/** The remote raised at the set. */
const CLICK: Pose = pose({
  ...SEATED,
  turn: -0.5,
  rSwing: 1.05,
  rOut: 0.35,
  rElbow: 0.45,
  rWrist: -0.2,
});
/** The battery between finger and thumb at the height of his face. */
const SHOW: Pose = pose({
  ...SEATED,
  bend: 0.15,
  lSwing: 1.25,
  lOut: 0.15,
  lElbow: 1.9,
  lTwist: 0.4,
  nod: 0.05,
});
/** Neo leans forward to look. */
const LEAN: Pose = pose({
  ...SIT,
  bend: 0.45,
  nod: -0.2,
  lSwing: 0.55,
  rSwing: 0.55,
  lElbow: 1.05,
  rElbow: 1.05,
  lTwist: 0.7,
  rTwist: 0.7,
});
/** Fingers resting on the arm of the chair, feeling the leather. */
const neoBody = NEO_CONSTRUCT.body;
const N_SEAT: V3 = [N_CHAIR[0], N_CHAIR[1], 0.06];
const M_SEAT: V3 = [M_CHAIR[0], M_CHAIR[1], 0.06];
const feelArm = turned(N_CHAIR[0], N_CHAIR[1], N_YAW);
const NEO_FEEL = reach(SIT, 'r', [...feelArm(-0.33, 0.12), 0.7] as V3, {
  at: N_SEAT,
  yaw: N_YAW,
  ...(neoBody ? { body: neoBody } : {}),
});
/** Behind his chair, one hand on top of the back, as he stood in the film. */
const N_BEHIND = off(1.0, -0.72);
const backTop = turned(N_CHAIR[0], N_CHAIR[1], N_YAW);
const NEO_LEAN_ON = reach(STAND, 'l', [...backTop(-0.12, -0.32), 1.24] as V3, {
  at: N_BEHIND,
  yaw: N_YAW,
  lean: true,
  ...(neoBody ? { body: neoBody } : {}),
});
const NEO_RUB = reach(STAND, 'l', [...backTop(0.2, -0.3), 1.2] as V3, {
  at: N_BEHIND,
  yaw: N_YAW,
  lean: true,
  ...(neoBody ? { body: neoBody } : {}),
});
const M_STAND = off(-1.55, 0.7);
/** Beside his chair, turned half to us and half to Neo, as he waited in the film. */
const M_WAIT = TOWARD_US + 0.5;
const M_FRONT = off(-1.0, 0.62);
const N_SIDE = off(1.72, -0.2);
const N_FRONT = off(1.0, 0.62);

/** The Radiola set on its four tapered legs; returns a map of its screen. */
function television(kit: SceneKit): (u: number, v: number) => Pt {
  const [x, y] = TV_AT;
  const m = turned(x, y, TV_YAW);
  for (const [u, v] of [
    [-0.25, -0.17],
    [0.25, -0.17],
    [-0.25, 0.17],
    [0.25, 0.17],
  ] as const) {
    const [lx, ly] = m(u, v);
    const [fx, fy] = m(u * 1.15, v * 1.2);
    kit.line([kit.iso.p(lx, ly, TV.legs), kit.iso.p(fx, fy, 0)], 1.1, { taper: 0.5, amp: 0 });
  }
  const body: Tones = { red: 0.5, green: 0.5, black: 0.55 };
  const faces = rbox(kit, x, y, TV.legs, TV.w, TV.d, TV.h, TV_YAW, body, {
    outline: 0.6,
    dark: 0.25,
  });
  // The screen side faces the set's +y; build the map from the viewer's left to right.
  const at = (u: number, v: number, z: number) => kit.iso.p(...m(u, v), z);
  const hw = TV.w / 2;
  const front = quadMap([
    at(-hw, TV.d / 2, TV.legs),
    at(hw, TV.d / 2, TV.legs),
    at(hw, TV.d / 2, TV.legs + TV.h),
    at(-hw, TV.d / 2, TV.legs + TV.h),
  ]);
  void faces;
  // A brass bezel round a screen with rounded corners, the dial strip beneath.
  const bezel = [front(0.06, 0.06), front(0.94, 0.06), front(0.94, 0.74), front(0.06, 0.74)];
  kit.face(bezel, { red: 0.35, green: 0.3, black: 0.15 }, { outline: 0.5 });
  const glass = [front(0.12, 0.68), front(0.88, 0.68), front(0.88, 0.12), front(0.12, 0.12)];
  kit.face(glass, { green: 0.2, blue: 0.3, black: 0.45 }, { outline: 0.6 });
  kit.face(
    [front(0.08, 0.8), front(0.92, 0.8), front(0.92, 0.92), front(0.08, 0.92)],
    { black: 0.7, red: 0.2 },
    { outline: 0.3 },
  );
  for (const u of [0.22, 0.5, 0.78]) {
    const [dx, dy] = front(u, 0.86);
    kit.face(
      ellipsePoints(dx, dy, 1.1, 1.1, 10),
      { red: 0.4, green: 0.35, black: 0.1 },
      { outline: 0.3 },
    );
  }
  return quadMap(glass);
}

/** The small brass pedestal table beside his chair, an ashtray on it. */
function sideTable(kit: SceneKit): void {
  const { iso } = kit;
  const [sx, sy] = SIDE_TABLE;
  kit.face(
    iso.circle([sx, sy, 0.01], 0.16, 'xy', 18),
    { red: 0.4, green: 0.35, black: 0.2 },
    { outline: 0.4 },
  );
  kit.box(
    sx - 0.025,
    sy - 0.025,
    0.02,
    sx + 0.025,
    sy + 0.025,
    0.6,
    { red: 0.45, green: 0.4, black: 0.1 },
    { outline: 0.4 },
  );
  kit.face(
    iso.circle([sx, sy, 0.6], 0.22, 'xy', 22),
    { red: 0.4, green: 0.38, black: 0.08 },
    { outline: 0.5 },
  );
  kit.face(
    iso.circle([sx + 0.03, sy + 0.02, 0.62], 0.07, 'xy', 14),
    { black: 0.25, blue: 0.1 },
    { outline: 0.35 },
  );
}

/** A soft shadow on the white, the only sign of a floor. */
function shadow(kit: SceneKit, x: number, y: number, rx: number, ry: number, tone = 0.09): void {
  kit.face(
    Array.from({ length: 18 }, (_, k) => {
      const a = (k / 18) * Math.PI * 2;
      return kit.iso.p(x + Math.cos(a) * rx, y + Math.sin(a) * ry, 0);
    }),
    { black: tone },
    { outline: 0 },
  );
}

/**
 * A tall steel rack of rifles standing on end. Its long side runs along x from `x0` and
 * faces +y, or with `alongY` runs along y from `y` and faces +x.
 */
function rack(kit: SceneKit, x0: number, y: number, len = 1.7, alongY = false): void {
  const steel: Tones = { black: 0.22, blue: 0.12 };
  // In the rack's own frame: a along its length, b across its depth toward the viewer.
  const P = (a: number, b: number, z: number) =>
    alongY ? kit.iso.p(x0 + b, y + a, z) : kit.iso.p(x0 + a, y + b, z);
  const bar = (a0: number, b0: number, z0: number, a1: number, b1: number, z1: number) =>
    alongY
      ? kit.box(x0 + b0, y + a0, z0, x0 + b1, y + a1, z1, steel, { outline: 0.4 })
      : kit.box(x0 + a0, y + b0, z0, x0 + a1, y + b1, z1, steel, { outline: 0.4 });
  for (const a of [0, len]) bar(a, 0, 0, a + 0.05, 0.42, 2.0);
  for (const z of [0.05, 0.95, 1.9]) bar(0, 0.02, z, len, 0.4, z + 0.05);
  // Two tiers of long guns standing in the slots, stocks down.
  for (const [z0, z1] of [
    [0.1, 0.92],
    [1.0, 1.86],
  ] as const)
    for (let i = 0; i < 13; i++) {
      const a = 0.1 + (i / 12) * (len - 0.2);
      const lean = ((i * 7) % 5) * 0.012 - 0.02;
      kit.line([P(a, 0.3, z0), P(a + lean, 0.3, z1)], i % 3 === 0 ? 1.5 : 1.1, {
        taper: 0.4,
        amp: 0.05,
      });
      // The stock and the magazine.
      kit.line([P(a, 0.3, z0), P(a + 0.03, 0.3, z0 + 0.18)], 2.0, { taper: 0.2, amp: 0 });
      kit.line([P(a + 0.01, 0.32, z0 + 0.36), P(a + 0.05, 0.32, z0 + 0.46)], 0.9, { amp: 0 });
    }
}

const chair = (kit: SceneKit, which: 'm' | 'n') =>
  which === 'm'
    ? wingChair(kit, M_CHAIR[0], M_CHAIR[1], M_YAW, chairOpts)
    : wingChair(kit, N_CHAIR[0], N_CHAIR[1], N_YAW, chairOpts);

/** Whoever stands behind a chair has it printed whole again over them. */
function chairsNearer(kit: SceneKit, at: V3): void {
  for (const [c, w] of [
    [M_CHAIR, 'm'],
    [N_CHAIR, 'n'],
  ] as const)
    if (c[0] + c[1] > at[0] + at[1] + 0.2 && Math.hypot(c[0] - at[0], c[1] - at[1]) < 1.2)
      chair(kit, w).all();
}

/** Small things in a hand: the remote, the battery. */
function inHand(kit: SceneKit, s: ActorState, side: 'l' | 'r', what: 'remote' | 'battery'): void {
  const J = placed(kit, s).sk.J;
  const tip = J[`${side}Tip`];
  const wr = J[`${side}Wr`];
  const p: V3 = [
    s.at[0] + (tip[0] + wr[0]) / 2,
    s.at[1] + (tip[1] + wr[1]) / 2,
    s.at[2] + (tip[2] + wr[2]) / 2,
  ];
  if (what === 'remote') {
    kit.box(
      p[0] - 0.03,
      p[1] - 0.03,
      p[2] - 0.01,
      p[0] + 0.03,
      p[1] + 0.03,
      p[2] + 0.02,
      { black: 0.9 },
      { outline: 0.3 },
    );
    return;
  }
  const [x, y] = kit.iso.p(p[0], p[1], p[2] + 0.04);
  kit.face(
    [
      [x - 0.9, y - 2.2],
      [x + 0.9, y - 2.2],
      [x + 0.9, y + 1.6],
      [x - 0.9, y + 1.6],
    ],
    { black: 0.85 },
    { outline: 0.3 },
  );
  kit.face(
    [
      [x - 0.9, y - 2.2],
      [x + 0.9, y - 2.2],
      [x + 0.9, y - 1.0],
      [x - 0.9, y - 1.0],
    ],
    { red: 0.6, green: 0.4 },
    { outline: 0 },
  );
}

/**
 * The Construct: the loading program, nothing but white. Two red wing chairs and an old
 * Radiola set, as Morpheus has them. He waits by his chair while Neo feels the leather
 * of the other; then both sit, Morpheus clicks through the world on the screen, holds up a
 * battery, and the gun racks rush in out of the white. The rabbit is the only thing on one
 * channel.
 */
export const theConstruct: SceneDef = {
  id: 'the-construct',
  room: { w: W, d: D, h: 2.4 },
  k: 62,
  seed: 1601,
  loop: LOOP,
  poster: 11,
  draw(kit) {
    const { iso } = kit;
    kit.face([iso.p(0, D, -0.4), iso.p(W, D, -0.4), iso.p(W, D, 0), iso.p(0, D, 0)], {
      black: 0.12,
    });
    kit.face([iso.p(W, 0, -0.4), iso.p(W, D, -0.4), iso.p(W, D, 0), iso.p(W, 0, 0)], {
      black: 0.22,
    });
    kit.face(iso.floor(0, 0, W, D), {}, { outline: 0.5 });
    // A white without end: only a breath of grey far off, and under each thing.
    shadow(kit, C[0] - 0.4, C[1] - 0.4, 2.2, 1.6, 0.03);
    shadow(kit, M_CHAIR[0], M_CHAIR[1], 0.6, 0.55);
    shadow(kit, N_CHAIR[0], N_CHAIR[1], 0.6, 0.55);
    shadow(kit, TV_AT[0], TV_AT[1], 0.42, 0.35);
    shadow(kit, SIDE_TABLE[0], SIDE_TABLE[1], 0.22, 0.22);
    sideTable(kit);
    television(kit);
    chair(kit, 'm').all();
    chair(kit, 'n').all();
  },
  motion: [
    // The gun racks of the loading program, rushing up from the white behind the set.
    {
      fps: 12,
      draw(kit, t) {
        const inn =
          between(t, RACKS[0], RACKS[1], 'out') * (1 - between(t, RACKS[2], RACKS[3], 'in'));
        if (inn <= 0) return;
        const { iso } = kit;
        // They arrive out of nowhere: a short last rush, streaked, then stillness.
        const d = (1 - inn) * -0.5;
        if (inn < 0.95)
          for (let i = 0; i < 7; i++) {
            const z = 0.3 + i * 0.25;
            kit.line(
              [iso.p(0.4 + i * 0.18, d - 0.6, z), iso.p(0.4 + i * 0.18, d - 0.05, z)],
              0.35,
              {
                amp: 0,
                taper: 0.8,
              },
            );
            kit.line(
              [iso.p(d - 0.6, 0.9 + i * 0.14, z), iso.p(d - 0.05, 0.9 + i * 0.14, z)],
              0.35,
              {
                amp: 0,
                taper: 0.8,
              },
            );
          }
        // One along the back and one down the far side, clear of everyone's path.
        shadow(kit, 1.0, 0.3 + d, 0.95, 0.3, 0.07);
        rack(kit, 0.12, 0.08 + d, 1.7);
        shadow(kit, 0.3 + d, 1.45, 0.3, 0.75, 0.07);
        rack(kit, 0.06 + d, 0.75, 1.4, true);
        // Everything in the room stands nearer than the racks.
        sideTable(kit);
        television(kit);
        chair(kit, 'm').all();
        chair(kit, 'n').all();
      },
    },
    // The screen: snow, the city, the rabbit alone, the ruined world, then off.
    {
      fps: 8,
      draw(kit, t) {
        const screen = television(kit);
        const ch = CLICKS.filter((c) => t >= c).length;
        const { print } = kit;
        if (CLICKS.some((c) => t >= c && t < c + 0.35)) {
          for (let i = 0; i < 46; i++) {
            const [x, y] = screen(
              ((i * 37) % 97) / 97,
              ((i * 53 + Math.floor(t * 8) * 11) % 89) / 89,
            );
            print.fill(polyPath(ellipsePoints(x, y, 0.5, 0.3, 6)), { black: 0.5 });
          }
          return;
        }
        if (ch === 1) {
          // A harbour city by day, as on the set: towers over water.
          kit.face(
            [screen(0, 0), screen(1, 0), screen(1, 0.6), screen(0, 0.6)],
            { blue: 0.35 },
            { outline: 0 },
          );
          kit.face(
            [screen(0, 0.78), screen(1, 0.78), screen(1, 1), screen(0, 1)],
            { blue: 0.55, green: 0.2 },
            { outline: 0 },
          );
          for (let b = 0; b < 9; b++) {
            const h = 0.2 + ((b * 29) % 47) / 100;
            const u0 = 0.05 + b * 0.1;
            kit.face(
              [
                screen(u0, 0.78),
                screen(u0 + 0.075, 0.78),
                screen(u0 + 0.075, 0.78 - h),
                screen(u0, 0.78 - h),
              ],
              { green: 0.25, black: 0.2 },
              { outline: 0.15 },
            );
          }
        } else if (ch === 2) {
          const a = screen(0.3, 0.15);
          const b = screen(0.7, 0.15);
          whiteRabbit(print, Math.min(a[0], b[0]), a[1], Math.abs(b[0] - a[0]) * 0.9, {
            seed: 4,
            outline: 0.3,
          });
        } else if (ch === 3) {
          // Scorched ground under a black sky, the city's stumps against it.
          kit.face(
            [screen(0, 0.55), screen(1, 0.55), screen(1, 1), screen(0, 1)],
            { red: 0.3, blue: 0.4, black: 0.45 },
            { outline: 0 },
          );
          for (let b = 0; b < 6; b++) {
            const h = 0.12 + ((b * 31) % 23) / 100;
            const u0 = 0.08 + b * 0.15;
            kit.face(
              [
                screen(u0, 0.56),
                screen(u0 + 0.06, 0.56),
                screen(u0 + 0.05, 0.56 - h),
                screen(u0 + 0.01, 0.56 - h),
              ],
              { black: 0.7 },
              { outline: 0 },
            );
          }
          kit.line([screen(0.6, 0.2), screen(0.68, 0.24), screen(0.75, 0.2)], 0.4, { amp: 0.1 });
        } else if (ch === 0 && t < CLICKS[0]!) {
          // Before he turns it on: a pale reflection on dead glass.
          kit.line([screen(0.15, 0.25), screen(0.4, 0.15)], 0.6, { amp: 0, ink: 'green' });
        }
        // Scan lines over whatever plays.
        if (ch > 0 && ch < 4)
          for (let r = 1; r < 8; r++)
            kit.line([screen(0, r / 8), screen(1, r / 8)], 0.15, { amp: 0, taper: 0 });
      },
    },
    // Morpheus: by his chair, round to the front, sits, works the remote, shows the battery.
    actor(
      MORPHEUS_SUIT,
      [
        { t: 0, pose: STEEPLE_STAND, at: M_STAND, yaw: M_WAIT },
        { t: 2.0, pose: { ...STEEPLE_STAND, turn: -0.25 } },
        { t: 3.6, pose: STEEPLE_STAND },
        ...travel(M_STAND, M_FRONT, 4.0, 5.2),
        { t: 5.5, pose: STAND, at: M_FRONT, yaw: M_YAW },
        { t: 6.3, pose: SEATED, at: M_SEAT, yaw: M_YAW },
        ...CLICKS.slice(0, 3).flatMap((c) => [
          { t: c - 0.6, pose: SEATED },
          { t: c - 0.1, pose: CLICK },
          { t: c + 0.6, pose: { ...CLICK, rSwing: 0.8 } },
          { t: c + 1.3, pose: { ...SEATED, turn: 0.35 } },
        ]),
        { t: BATTERY[0] - 0.3, pose: SEATED },
        { t: BATTERY[0] + 0.3, pose: SHOW },
        { t: BATTERY[1], pose: SHOW },
        { t: CLICKS[3]! - 0.3, pose: CLICK },
        { t: CLICKS[3]! + 0.4, pose: SEATED },
        { t: 18.4, pose: SEATED, at: M_SEAT },
        { t: 19.2, pose: STAND, at: M_FRONT },
        ...travel(M_FRONT, M_STAND, 19.5, 20.8),
        { t: 21.3, pose: STEEPLE_STAND, at: M_STAND, yaw: M_WAIT },
      ],
      {
        before: (kit, t, s) => {
          if (t < 5.9 || t > 18.9) shadow(kit, s.at[0], s.at[1], 0.28, 0.22, 0.1);
        },
        after: (kit, t, s) => {
          if (t > 5.9 && t < 18.9) chair(kit, 'm').front();
          else chairsNearer(kit, s.at);
          if (t > 6.6 && t < 18.0 && (t < BATTERY[0] - 0.2 || t > BATTERY[1] + 0.2))
            inHand(kit, s, 'r', 'remote');
          if (t > BATTERY[0] + 0.1 && t < BATTERY[1]) inHand(kit, s, 'l', 'battery');
        },
      },
    ),
    // Neo: behind the other chair feeling the leather, round to sit, watching, leaning in.
    actor(
      NEO_CONSTRUCT,
      [
        { t: 0, pose: NEO_LEAN_ON, at: N_BEHIND, yaw: N_YAW },
        { t: 1.6, pose: NEO_RUB },
        { t: 2.6, pose: NEO_LEAN_ON },
        { t: 3.4, pose: { ...NEO_LEAN_ON, nod: 0.25 } },
        { t: 4.0, pose: STAND, at: N_BEHIND, yaw: facing(N_BEHIND, N_SIDE) },
        ...travel(N_BEHIND, N_SIDE, 4.2, 4.9),
        ...travel(N_SIDE, N_FRONT, 4.9, 5.9),
        { t: 6.2, pose: STAND, at: N_FRONT, yaw: N_YAW },
        { t: 7.0, pose: SIT, at: N_SEAT, yaw: N_YAW },
        { t: 7.6, pose: { ...SIT, turn: 0.55 } },
        { t: 9.2, pose: { ...SIT, turn: 0.6, nod: 0.08 } },
        { t: 10.2, pose: NEO_FEEL },
        { t: 11.4, pose: { ...NEO_FEEL, turn: 0.55 } },
        { t: 12.6, pose: { ...SIT, turn: 0.6 } },
        { t: 13.4, pose: { ...LEAN, turn: 0.55 } },
        { t: 14.8, pose: { ...LEAN, turn: 0.75 } },
        { t: 15.6, pose: { ...LEAN, turn: 0.9, nod: -0.05 } },
        { t: 17.0, pose: { ...SIT, turn: 0.2 } },
        { t: 18.0, pose: SIT, at: N_SEAT },
        { t: 18.8, pose: STAND, at: N_FRONT, yaw: N_YAW },
        ...travel(N_FRONT, N_SIDE, 19.0, 20.0),
        ...travel(N_SIDE, N_BEHIND, 20.0, 20.8),
        { t: 21.2, pose: STAND, at: N_BEHIND, yaw: N_YAW },
        { t: 22, pose: NEO_LEAN_ON },
      ],
      {
        before: (kit, t, s) => {
          if (t < 6.6 || t > 18.4) shadow(kit, s.at[0], s.at[1], 0.26, 0.2, 0.1);
        },
        after: (kit, t, s) => {
          if (t > 6.6 && t < 18.4) chair(kit, 'n').front();
          else chairsNearer(kit, s.at);
        },
      },
    ),
  ],
};
