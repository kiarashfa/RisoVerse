import { CROUCH, LEAP, POINT, RUN, STAND } from '@engine/figure/poses';
import type { Body, Pose } from '@engine/figure/skeleton';
import type { V3 } from '@engine/iso/iso';
import { actor, between, perform, type ActorState, type Beat } from '@engine/motion/timeline';
import { ellipsePoints, polyPath, type Pt } from '@engine/geom';
import type { Tones } from '@engine/ink/inks';
import { lightTones, steppedLight } from '@engine/light/rings';
import type { SceneDef, SceneKit } from '@engine/types';
import { COP, SMITH, TRINITY } from '../figures/cast';
import { quadMap, sideQuad } from '../lib/props';
import { rabbitPoints } from '../lib/rabbit';
import { facing, leap, nearer, roll, travel } from '../lib/stage';

const W = 6.6;
const D = 4.8;
/** The alley between the two buildings, running front to back into the street. */
const ALLEY = { x0: 2.7, x1: 3.9 };
/** Building B stops short of the front, leaving a street corner. */
const B_FRONT = 3.2;
const ROOF_A = 4.4;
/** Far lower than A: the jump the police call impossible. */
const ROOF_B = 2.0;

const BRICK: Tones = { green: 0.5, red: 0.22, blue: 0.3, black: 0.3 };
const BRICK_LIT: Tones = { green: 0.42, red: 0.25, blue: 0.2, black: 0.18 };
const BRICK_DARK: Tones = { green: 0.55, blue: 0.5, black: 0.5 };
/** Building B's older brick, warmer than the block across the alley. */
const OLIVE: Tones = { red: 0.38, green: 0.45, black: 0.22 };
const OLIVE_DARK: Tones = { red: 0.42, green: 0.5, blue: 0.15, black: 0.35 };
const TAR: Tones = { green: 0.45, blue: 0.35, black: 0.32 };
const TAR_B: Tones = { green: 0.5, blue: 0.3, black: 0.25 };
const STREET: Tones = { green: 0.45, blue: 0.55, black: 0.45 };
const WINDOW_LIT: Tones = { green: 0.15, red: 0.06 };
const WINDOW_DARK: Tones = { green: 0.5, blue: 0.6, black: 0.6 };

/** Brick courses and a grid of windows across a wall face given by its quad map. */
function facade(
  kit: SceneKit,
  map: (u: number, v: number) => Pt,
  {
    floors,
    bays,
    lit = 0.3,
    courses = 30,
  }: { floors: number; bays: number; lit?: number; courses?: number },
) {
  for (let i = 1; i < courses; i++) {
    const v = i / courses;
    kit.line([map(0, v), map(1, v)], 0.14, { amp: 0.08, taper: 0 });
  }
  const r = kit.fixed;
  for (let f = 0; f < floors; f++)
    for (let b = 0; b < bays; b++) {
      const u0 = (b + 0.28) / bays;
      const u1 = (b + 0.72) / bays;
      const v0 = (f + 0.25) / floors;
      const v1 = (f + 0.7) / floors;
      const on = r() < lit;
      const q = [map(u0, v1), map(u1, v1), map(u1, v0), map(u0, v0)];
      kit.face(q, on ? WINDOW_LIT : WINDOW_DARK, { outline: 0.5 });
      // Sash bar, and a sill catching the light.
      kit.line([map((u0 + u1) / 2, v0), map((u0 + u1) / 2, v1)], 0.3, { amp: 0 });
      kit.line([map(u0 - 0.02, v1 + 0.02), map(u1 + 0.02, v1 + 0.02)], 0.5, { amp: 0 });
      if (on && r() < 0.5) {
        // A drawn blind, half down.
        const vm = v0 + (v1 - v0) * (0.3 + r() * 0.3);
        kit.face(
          [map(u0, vm), map(u1, vm), map(u1, v0), map(u0, v0)],
          { red: 0.15, green: 0.25 },
          { outline: 0.3 },
        );
      }
    }
}

/** A low parapet with a coping along the edge of a roof, from a to b at roof height z. */
function parapet(
  kit: SceneKit,
  a: readonly [number, number],
  b: readonly [number, number],
  z: number,
) {
  const t = 0.12;
  const [x0, y0] = a;
  const [x1, y1] = b;
  kit.box(
    Math.min(x0, x1),
    Math.min(y0, y1),
    z,
    Math.max(x0, x1) + (x0 === x1 ? t : 0),
    Math.max(y0, y1) + (y0 === y1 ? t : 0),
    z + 0.35,
    {
      top: { green: 0.25, blue: 0.15, black: 0.12 },
      left: BRICK,
      right: BRICK_DARK,
    },
  );
}

/** The chase repeats on its own period; the street and the rain run on the scene loop. */
const CHASE = 8;
const LOOP = 16;
const HUT_Y = 1.3;
const SHED_Y = 1.35;
/** The hut's window (her way out) and door (the police's), and the shed's door, by x. */
const WINDOW_X = 2.28;
const HUT_DOOR_X = 1.92;
const SHED_DOOR_X = 5.26;

/** The stair hut's front, as a unit map: u from its right end, v from its top. */
function hutFace(kit: SceneKit) {
  return quadMap(sideQuad(kit, '+y', HUT_Y, 1.6, 2.5, ROOF_A, ROOF_A + 2.0));
}

/** A door in a wall facing +y, standing open by `open` (0 shut, 1 swung fully in). */
function door(
  kit: SceneKit,
  x0: number,
  x1: number,
  y: number,
  z: number,
  h: number,
  open: number,
) {
  const { iso } = kit;
  if (open > 0.02)
    kit.face(iso.wallX(y + 0.002, x0, x1, z, z + h), { black: 0.8, green: 0.2 }, { outline: 0.4 });
  // The leaf swings in about its left jamb; shut, it is the face of the wall.
  const a = open * 1.4;
  const w = x1 - x0;
  const fx = x0 + Math.cos(a) * w;
  const fy = y - Math.sin(a) * w + 0.003;
  const leaf = [
    iso.p(x0, y + 0.003, z),
    iso.p(fx, fy, z),
    iso.p(fx, fy, z + h),
    iso.p(x0, y + 0.003, z + h),
  ];
  if (open < 0.98) kit.face(leaf, { green: 0.35, blue: 0.3, black: 0.4 }, { outline: 0.5 });
}

function doors(kit: SceneKit, t: number): void {
  const hut =
    between(t, 2.45, 2.75) * (1 - between(t, 3.35, 3.7)) +
    between(t, 6.5, 6.8) * (1 - between(t, 7.75, 7.98));
  door(kit, HUT_DOOR_X - 0.17, HUT_DOOR_X + 0.17, HUT_Y, ROOF_A, 1.7, hut);
  const shed = between(t, 4.0, 4.3) * (1 - between(t, 5.5, 5.9));
  door(kit, SHED_DOOR_X - 0.17, SHED_DOOR_X + 0.17, SHED_Y, ROOF_B, 1.25, shed);
}

/** Her route and his: out of the window, round to the edge, over, and to the shed door. */
const SILL: V3 = [WINDOW_X, HUT_Y + 0.1, ROOF_A + 0.6];
const DOWN: V3 = [WINDOW_X, HUT_Y + 0.45, ROOF_A];
const BEND: V3 = [2.12, 3.25, ROOF_A];
const EDGE: V3 = [2.6, 2.95, ROOF_A];
const LANDING: V3 = [4.45, 2.55, ROOF_B];
const ROLLED: V3 = [5.25, 2.35, ROOF_B];
const DOORSTEP: V3 = [SHED_DOOR_X, SHED_Y + 0.22, ROOF_B];
const INSIDE: V3 = [SHED_DOOR_X, SHED_Y - 0.25, ROOF_B];
const RUNS = { clip: RUN, rate: 1.7 };

function chase(t0: number, who: 'trinity' | 'agent', body?: Body): Beat[] {
  const T = (t: number) => t0 + t;
  const landed: Beat[] =
    who === 'trinity'
      ? [
          { t: T(2.75), pose: CROUCH, at: LANDING, yaw: facing(LANDING, ROLLED) },
          ...roll(LANDING, ROLLED, T(2.85), T(3.55), body),
          { t: T(3.8), pose: STAND, at: ROLLED, yaw: facing(ROLLED, DOORSTEP) },
          ...travel(ROLLED, DOORSTEP, T(3.85), T(4.3), RUNS),
        ]
      : [
          // Agents land like cats: a dip, and straight on.
          {
            t: T(2.75),
            pose: { ...CROUCH, bend: 0.25, dz: -0.2 },
            at: LANDING,
            yaw: facing(LANDING, DOORSTEP),
          },
          { t: T(2.95), pose: STAND },
          ...travel(LANDING, DOORSTEP, T(3.0), T(3.65), RUNS),
        ];
  const through = who === 'trinity' ? T(4.3) : T(3.65);
  return [
    { t: T(0), pose: CROUCH, at: SILL, yaw: 0 },
    { t: T(0.25), pose: CROUCH },
    { t: T(0.55), pose: { ...CROUCH, bend: 0.3 }, at: DOWN, ease: 'out' },
    ...travel(DOWN, BEND, T(0.65), T(1.45), RUNS),
    ...travel(BEND, EDGE, T(1.45), T(1.85), RUNS),
    ...leap(EDGE, LANDING, T(1.9), T(2.75), LEAP),
    ...landed,
    ...travel(DOORSTEP, INSIDE, through, through + 0.35, RUNS),
  ];
}

const TRINITY_BEATS = chase(0, 'trinity', TRINITY.body);
const SMITH_T = 1.4;
const SMITH_BEATS: Beat[] = [
  { t: 0, pose: CROUCH, at: SILL, yaw: 0 },
  ...chase(SMITH_T, 'agent', SMITH.body),
];
const looped = (perf: (t: number) => ActorState, seen: (t: number) => boolean) => (t: number) => {
  const tt = ((t % CHASE) + CHASE) % CHASE;
  return seen(tt) ? perf(tt) : null;
};
const smithTrack = looped(
  perform(SMITH, SMITH_BEATS, CHASE),
  (t) => t >= SMITH_T && t < SMITH_T + 3.95,
);

/** Two officers out of the hut door, to the edge of the roof, pointing and shining a torch. */
const COP_SPOTS: V3[] = [
  [2.45, 3.75, ROOF_A],
  [2.12, 4.2, ROOF_A],
];
const HUT_IN: V3 = [HUT_DOOR_X, HUT_Y - 0.25, ROOF_A];
const HUT_OUT: V3 = [HUT_DOOR_X, HUT_Y + 0.3, ROOF_A];
/** A torch held out at shoulder height. */
const TORCH: Pose = { ...STAND, rSwing: 1.35, rOut: 0.2, rElbow: 0.2, lSwing: 0.3, lElbow: 0.5 };
function copBeats(i: number): Beat[] {
  const d = i * 0.35;
  const spot = COP_SPOTS[i]!;
  const toRoofB = facing(spot, LANDING);
  return [
    { t: 0, pose: STAND, at: HUT_IN, yaw: 0 },
    ...travel(HUT_IN, HUT_OUT, 2.55 + d, 2.85 + d, RUNS),
    ...travel(HUT_OUT, spot, 2.85 + d, 3.75 + d, RUNS),
    { t: 3.95 + d, pose: STAND, at: spot, yaw: toRoofB },
    { t: 4.3 + d, pose: i === 0 ? POINT : TORCH, yaw: toRoofB },
    { t: 5.5, pose: i === 0 ? POINT : TORCH },
    { t: 5.7 + i * 0.6, pose: STAND, yaw: facing(spot, HUT_OUT) },
    ...travel(spot, HUT_OUT, 5.8 + i * 0.6, 6.7 + i * 0.6),
    ...travel(HUT_OUT, HUT_IN, 6.7 + i * 0.6, 7.2 + i * 0.6),
    { t: CHASE, pose: STAND, at: HUT_IN },
  ];
}
const copVisible = (i: number) => (t: number) => t > 2.6 + i * 0.35 && t < 7.1 + i * 0.6;
const copTrack = (i: number) => looped(perform(COP, copBeats(i), CHASE), copVisible(i));
function cops() {
  return [0, 1].map((i) =>
    actor(COP, copBeats(i), {
      period: CHASE,
      visible: copVisible(i),
    }),
  );
}

/**
 * The opening chase: a night street corner cut open to show both rooftops and the alley
 * between them. Trinity climbs out of the stair hut, runs, leaps the alley down to the lower
 * roof, rolls and is gone through the shed door; Agent Smith makes the same leap behind her,
 * and the police pull up at the edge. Rain streaks everything, a squad car's lights flash on
 * the street and the payphone rings. The rabbit is a stencil sprayed on the alley wall.
 */
export const rooftopEscape: SceneDef = {
  id: 'rooftop-escape',
  room: { w: W, d: D, h: ROOF_A + 0.4 },
  k: 36,
  seed: 1001,
  pad: { top: 110 },
  loop: LOOP,
  poster: 2.3,
  draw(kit) {
    const { iso, print } = kit;
    const r = kit.fixed;

    // ---- The slab the block stands on, then the streets.
    kit.face([iso.p(0, D, -0.4), iso.p(W, D, -0.4), iso.p(W, D, 0), iso.p(0, D, 0)], {
      green: 0.6,
      blue: 0.45,
      black: 0.45,
    });
    kit.face([iso.p(W, 0, -0.4), iso.p(W, D, -0.4), iso.p(W, D, 0), iso.p(W, 0, 0)], {
      green: 0.55,
      blue: 0.55,
      black: 0.6,
    });
    const streetPts = [
      iso.p(ALLEY.x0, 0, 0),
      iso.p(ALLEY.x1, 0, 0),
      iso.p(ALLEY.x1, B_FRONT, 0),
      iso.p(W, B_FRONT, 0),
      iso.p(W, D, 0),
      iso.p(ALLEY.x0, D, 0),
    ];
    kit.face(streetPts, STREET);
    const street = polyPath(streetPts);
    const lampAt = iso.p(4.35, 3.75, 0);
    steppedLight(
      print,
      4,
      (i) => ellipsePoints(lampAt[0], lampAt[1], 64 - i * 15, 30 - i * 7, 30),
      (i, n) => lightTones(STREET, { green: 0.18, blue: 0.1, black: 0.05 }, (i + 1) / n),
      { knockout: true, clip: street, seed: kit.seed() },
    );
    // Lane markings and a manhole on the cross street.
    for (let x = 3.0; x < W; x += 0.8)
      kit.line([iso.p(x, 4.45, 0), iso.p(x + 0.4, 4.45, 0)], 0.5, { amp: 0.05, ink: 'green' });
    const mh = iso.p(4.0, 4.3, 0);
    kit.face(ellipsePoints(mh[0], mh[1], 6, 3, 20), { black: 0.7 }, { outline: 0.4 });

    // ---- Building A: the tall block on the left, its alley wall facing us.
    const aEast = sideQuad(kit, '+x', ALLEY.x0, 0, D, 0, ROOF_A);
    kit.face(aEast, BRICK_LIT);
    const am = quadMap(aEast);
    facade(kit, am, { floors: 5, bays: 6, lit: 0.35, courses: 48 });
    // The rabbit, stencilled in paint on the bricks by the corner, at street level.
    const stencil = rabbitPoints(0, 0, 1).map(([u, v]) => am(0.82 + u * 0.05, 0.87 + v * 0.08));
    print.erase(polyPath(stencil));
    const aFront = sideQuad(kit, '+y', D, 0, ALLEY.x0, 0, ROOF_A);
    kit.face(aFront, BRICK_DARK);
    facade(kit, quadMap(aFront), { floors: 5, bays: 3, lit: 0.25, courses: 48 });

    // Fire escape zigzagging up the alley wall: landings, railings and stairs.
    const fx = ALLEY.x0;
    for (let f = 1; f < 5; f++) {
      const z = (f / 5) * ROOF_A + 0.03;
      const y0 = f % 2 ? 0.7 : 1.9;
      kit.box(fx, y0, z, fx + 0.5, y0 + 1.3, z + 0.04, { black: 0.85 }, { outline: 0.35 });
      for (let i = 0; i <= 6; i++)
        kit.line(
          [iso.p(fx + 0.5, y0 + i * (1.3 / 6), z), iso.p(fx + 0.5, y0 + i * (1.3 / 6), z + 0.5)],
          0.2,
          {
            amp: 0,
          },
        );
      kit.line([iso.p(fx + 0.5, y0, z + 0.5), iso.p(fx + 0.5, y0 + 1.3, z + 0.5)], 0.35, {
        amp: 0,
      });
      if (f < 4) {
        const zz = ((f + 1) / 5) * ROOF_A;
        const ya = f % 2 ? y0 + 1.3 : y0;
        kit.line([iso.p(fx + 0.28, ya, z), iso.p(fx + 0.28, f % 2 ? 1.9 : 2.0, zz)], 0.5, {
          amp: 0,
        });
      }
    }
    // The drop ladder, hanging over the alley.
    kit.line([iso.p(fx + 0.4, 0.8, ROOF_A / 5), iso.p(fx + 0.4, 0.8, 0.3)], 0.3, { amp: 0 });
    kit.line([iso.p(fx + 0.4, 1.0, ROOF_A / 5), iso.p(fx + 0.4, 1.0, 0.3)], 0.3, { amp: 0 });

    // ---- Building A's roof: tar, parapets, the stair bulkhead, the water tank, vents.
    kit.face(iso.floor(0, 0, ALLEY.x0, D, ROOF_A), TAR);
    for (let x = 0.55; x < ALLEY.x0; x += 0.55)
      kit.line([iso.p(x, 0, ROOF_A), iso.p(x, D, ROOF_A)], 0.25, { amp: 0.2 });
    parapet(kit, [0, -0.12], [ALLEY.x0, -0.12], ROOF_A);
    parapet(kit, [-0.12, 0], [-0.12, D], ROOF_A);
    const tank = { x: 0.85, y: 0.85, r: 0.55, z0: ROOF_A + 1.1, z1: ROOF_A + 2.4 };
    for (const [lx, ly] of [
      [0.45, 0.45],
      [1.2, 0.45],
      [0.45, 1.2],
      [1.2, 1.2],
    ] as const)
      kit.box(lx, ly, ROOF_A, lx + 0.08, ly + 0.08, tank.z0, { red: 0.3, green: 0.4, black: 0.35 });
    kit.line([iso.p(0.49, 1.24, ROOF_A + 0.3), iso.p(1.24, 1.24, ROOF_A + 1.0)], 0.4, { amp: 0 });
    kit.line([iso.p(1.24, 0.49, ROOF_A + 0.3), iso.p(1.24, 1.24, ROOF_A + 1.0)], 0.4, { amp: 0 });
    const arc = (z: number, n = 24): Pt[] => {
      const out: Pt[] = [];
      for (let i = 0; i <= n; i++) {
        const a = -Math.PI * 0.25 + (i / n) * Math.PI;
        out.push(iso.p(tank.x + Math.cos(a) * tank.r, tank.y + Math.sin(a) * tank.r, z));
      }
      return out;
    };
    kit.face([...arc(tank.z0), ...arc(tank.z1).reverse()], { red: 0.35, green: 0.45, black: 0.25 });
    for (let i = 1; i < 8; i++) {
      const a = -Math.PI * 0.25 + (i / 8) * Math.PI;
      const px = tank.x + Math.cos(a) * tank.r;
      const py = tank.y + Math.sin(a) * tank.r;
      kit.line([iso.p(px, py, tank.z0), iso.p(px, py, tank.z1)], 0.25, { amp: 0.1 });
    }
    for (const z of [tank.z0 + 0.3, tank.z0 + 0.8]) kit.line(arc(z, 16), 0.5, { amp: 0.05 });
    kit.face(iso.circle([tank.x, tank.y, tank.z1], tank.r, 'xy', 28), {
      red: 0.3,
      green: 0.35,
      black: 0.15,
    });
    const rim = iso
      .circle([tank.x, tank.y, tank.z1], tank.r * 1.05, 'xy', 28)
      .filter((_, i) => i <= 14);
    kit.face([...rim, iso.p(tank.x, tank.y, tank.z1 + 0.45)], {
      red: 0.35,
      green: 0.4,
      black: 0.35,
    });

    kit.box(1.6, 0.2, ROOF_A, 2.5, 1.3, ROOF_A + 2.0, {
      top: { green: 0.3, blue: 0.2, black: 0.2 },
      left: BRICK_LIT,
      right: BRICK,
    });
    // Her way out is the hut's window; the police come through its door.
    const bd = hutFace(kit);
    kit.face(
      [bd(0.08, 0.7), bd(0.42, 0.7), bd(0.42, 0.32), bd(0.08, 0.32)],
      { black: 0.75, green: 0.25 },
      { outline: 0.5 },
    );
    kit.line([bd(0.06, 0.71), bd(0.44, 0.71)], 0.8, { amp: 0 });
    kit.box(0.4, 2.3, ROOF_A, 1.4, 3.2, ROOF_A + 0.35, {
      top: { blue: 0.3, green: 0.2 },
      left: BRICK,
      right: BRICK_DARK,
    });
    for (let i = 1; i < 4; i++)
      kit.line(
        [iso.p(0.4 + i * 0.25, 2.3, ROOF_A + 0.35), iso.p(0.4 + i * 0.25, 3.2, ROOF_A + 0.35)],
        0.3,
        {
          amp: 0,
        },
      );
    for (const [vx, vy] of [
      [1.9, 3.5],
      [0.5, 3.9],
    ] as const) {
      kit.box(vx, vy, ROOF_A, vx + 0.14, vy + 0.14, ROOF_A + 0.5, { black: 0.65, blue: 0.2 });
      kit.box(vx - 0.05, vy - 0.05, ROOF_A + 0.5, vx + 0.19, vy + 0.19, ROOF_A + 0.56, {
        black: 0.8,
      });
    }
    kit.line([iso.p(2.3, 1.6, ROOF_A), iso.p(2.3, 1.6, ROOF_A + 2.6)], 0.35, { amp: 0 });
    for (let i = 0; i < 4; i++) {
      const z = ROOF_A + 1.6 + i * 0.25;
      kit.line([iso.p(2.0 + i * 0.05, 1.6, z), iso.p(2.6 - i * 0.05, 1.6, z)], 0.3, { amp: 0 });
    }

    // ---- Building B across the alley: two storeys, with a stair shed on its roof.
    const bFront = sideQuad(kit, '+y', B_FRONT, ALLEY.x1, W, 0, ROOF_B);
    kit.face(bFront, OLIVE);
    facade(kit, quadMap(bFront), { floors: 2, bays: 5, lit: 0.4, courses: 22 });
    const bSide = sideQuad(kit, '+x', W, 0, B_FRONT, 0, ROOF_B);
    kit.face(bSide, OLIVE_DARK);
    facade(kit, quadMap(bSide), { floors: 2, bays: 4, lit: 0.3, courses: 22 });
    kit.face(iso.floor(ALLEY.x1, 0, W, B_FRONT, ROOF_B), TAR_B);
    for (let y = 0.5; y < B_FRONT; y += 0.5)
      kit.line([iso.p(ALLEY.x1, y, ROOF_B), iso.p(W, y, ROOF_B)], 0.25, { amp: 0.2 });
    parapet(kit, [ALLEY.x1, -0.12], [W, -0.12], ROOF_B);
    kit.box(4.9, 0.25, ROOF_B, 6.2, 1.35, ROOF_B + 1.5, {
      top: { green: 0.3, blue: 0.2, black: 0.2 },
      left: BRICK_LIT,
      right: BRICK,
    });
    // Her way in: the shed's lit window.
    const shed = quadMap(sideQuad(kit, '+y', 1.35, 4.9, 6.2, ROOF_B, ROOF_B + 1.5));
    kit.face([shed(0.12, 0.85), shed(0.5, 0.85), shed(0.5, 0.2), shed(0.12, 0.2)], WINDOW_LIT, {
      outline: 0.5,
    });
    kit.line([shed(0.31, 0.2), shed(0.31, 0.85)], 0.3, { amp: 0 });
    kit.line([shed(0.12, 0.52), shed(0.5, 0.52)], 0.3, { amp: 0 });
    kit.box(5.55, 2.35, ROOF_B, 6.35, 2.95, ROOF_B + 0.12, {
      top: { black: 0.6 },
      left: BRICK,
      right: BRICK_DARK,
    });
    kit.box(6.17, 2.57, ROOF_B + 0.12, 6.23, 2.63, ROOF_B + 0.7, { black: 0.8 });
    const dish = iso.p(6.2, 2.6, ROOF_B + 0.85);
    kit.face(
      ellipsePoints(dish[0], dish[1], 6, 8, 20, 0.5),
      { blue: 0.2, green: 0.1 },
      { outline: 0.6 },
    );
    for (let i = 0; i < 40; i++) {
      const p = iso.p(ALLEY.x1 + r() * (W - ALLEY.x1), 1.5 + r() * (B_FRONT - 1.6), ROOF_B);
      print.erase(polyPath(ellipsePoints(p[0], p[1], 0.35, 0.2, 6)));
    }

    // ---- The corner: a kerb, a street lamp, a hydrant and the payphone booth.
    kit.box(ALLEY.x1, B_FRONT, 0, W, B_FRONT + 0.85, 0.12, {
      top: { green: 0.3, blue: 0.25, black: 0.15 },
      left: { green: 0.4, blue: 0.4, black: 0.3 },
      right: { green: 0.4, blue: 0.4, black: 0.35 },
    });
    kit.box(4.33, 3.73, 0.12, 4.37, 3.77, 3.0, { black: 0.85 });
    kit.box(4.2, 3.7, 3.0, 4.5, 3.8, 3.12, { black: 0.8 });
    kit.box(5.6, 3.5, 0.12, 5.78, 3.68, 0.55, { red: 0.4, green: 0.5, black: 0.3 });
    kit.box(5.56, 3.46, 0.48, 5.82, 3.72, 0.55, { red: 0.4, green: 0.5, black: 0.45 });

    const bx = 4.75;
    const by = 3.27;
    kit.box(bx, by, 0.12, bx + 0.7, by + 0.7, 2.25, {
      top: { green: 0.7, black: 0.4 },
      left: { green: 0.2, blue: 0.15 },
      right: { green: 0.28, blue: 0.2 },
    });
    for (const [f, q] of [
      ['+y', sideQuad(kit, '+y', by + 0.7, bx, bx + 0.7, 0.12, 2.25)],
      ['+x', sideQuad(kit, '+x', bx + 0.7, by, by + 0.7, 0.12, 2.25)],
    ] as const) {
      const m = quadMap(q);
      kit.line([m(0.04, 0), m(0.04, 1)], 0.9, { amp: 0 });
      kit.line([m(0.96, 0), m(0.96, 1)], 0.9, { amp: 0 });
      kit.line([m(0, 0.12), m(1, 0.12)], 0.8, { amp: 0 });
      kit.line([m(0, 0.62), m(1, 0.62)], 0.4, { amp: 0 });
      if (f === '+y') {
        // The handset inside, seen through the glass, and the ring in the air around it.
        kit.face(
          [m(0.38, 0.3), m(0.62, 0.3), m(0.62, 0.56), m(0.38, 0.56)],
          { black: 0.85 },
          { outline: 0.3 },
        );
        const [hx, hy] = m(0.5, 0.36);
        for (let i = 1; i <= 3; i++) {
          const ring = (sgn: number): Pt[] =>
            [0, 1, 2, 3, 4].map((k) => {
              const a = -0.6 + (k / 4) * 1.2;
              return [
                hx + sgn * Math.cos(a) * (2 + i * 1.6),
                hy + Math.sin(a) * (2 + i * 1.6),
              ] as const;
            });
          kit.line(ring(1), 0.35, { amp: 0.05, ink: 'green' });
          kit.line(ring(-1), 0.35, { amp: 0.05, ink: 'green' });
        }
      }
    }

    // The agents' black sedan, parked on the cross street.
    kit.box(5.0, 4.15, 0.12, 6.5, 4.75, 0.6, {
      top: { black: 0.85 },
      left: { black: 0.75, blue: 0.2 },
      right: { black: 0.9 },
    });
    kit.box(5.35, 4.2, 0.6, 6.1, 4.7, 0.95, {
      top: { black: 0.85 },
      left: { green: 0.3, blue: 0.45, black: 0.35 },
      right: { black: 0.9 },
    });
    for (const wx of [5.3, 6.15]) {
      const wc = iso.p(wx, 4.75, 0.25);
      kit.face(ellipsePoints(wc[0], wc[1], 4.5, 5.5, 16, 0.5), { black: 1 }, { outline: 0 });
    }

    // ---- Rain over everything: paper-white streaks over dark ink, green over light.
    const top = iso.p(0, 0, ROOF_A + 3);
    const left = iso.p(0, D, 0);
    const right = iso.p(W, 0, 0);
    const bottom = iso.p(W, D, 0);
    for (let i = 0; i < 900; i++) {
      const x = left[0] + r() * (right[0] - left[0]);
      const y = top[1] + r() * (bottom[1] - top[1]);
      const len = 4 + r() * 6;
      const streak = polyPath([
        [x - 0.14, y],
        [x + 0.14, y],
        [x - len * 0.18 + 0.05, y + len],
        [x - len * 0.18 - 0.05, y + len],
      ]);
      if (i % 3) print.erase(streak);
      else print.ink(streak, 'green', 0.8);
    }
  },
  motion: [
    // The hut's door and the shed's door, swinging in as people pass.
    { fps: 12, period: CHASE, draw: (kit, t) => doors(kit, t) },
    // A squad car's light bar in the alley mouth, throwing red and blue on the street.
    {
      fps: 8,
      period: 0.75,
      draw(kit, t) {
        const { iso, print } = kit;
        const red = t < 0.375;
        const at = iso.p(3.33, red ? 3.92 : 4.08, 1.0);
        const glow = iso.p(3.33, 4.0, 0);
        steppedLight(
          print,
          2,
          (i) => ellipsePoints(glow[0] + (red ? -6 : 6), glow[1], 26 - i * 9, 12 - i * 4, 24),
          (i) => (red ? { red: 0.18 + i * 0.1 } : { blue: 0.18 + i * 0.1 }),
          { knockout: false, seed: 7 },
        );
        print.erase(polyPath(ellipsePoints(at[0], at[1], 2.4, 1.6, 10)));
        print.fill(
          polyPath(ellipsePoints(at[0], at[1], 1.8, 1.2, 10)),
          red ? { red: 1 } : { blue: 1 },
        );
      },
    },
    // The police: out of the hut door after the agent, to the edge, and back.
    ...cops(),
    // Agent Smith, a beat behind her all the way, landing on his feet.
    actor(SMITH, SMITH_BEATS, {
      period: CHASE,
      visible: (t) => t >= SMITH_T && t < SMITH_T + 3.95,
      cover: (kit, t, s) => nearer(kit, t, s.at, [copTrack(0), copTrack(1)]),
    }),
    // Trinity: out of the hut window, the leap, the roll, and in through the shed door.
    actor(TRINITY, TRINITY_BEATS, {
      period: CHASE,
      visible: (t) => t < 4.45,
      cover: (kit, t, s) => nearer(kit, t, s.at, [smithTrack, copTrack(0), copTrack(1)]),
    }),
  ],
};
