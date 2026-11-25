import { CROUCH, SIT, STAND } from '@engine/figure/poses';
import { placedJoints, reach } from '@engine/figure/reach';
import { pose, type Body, type Pose } from '@engine/figure/skeleton';
import { ellipsePoints, polyPath, type Pt } from '@engine/geom';
import type { Tones } from '@engine/ink/inks';
import type { V3 } from '@engine/iso/iso';
import { lightTones, steppedLight } from '@engine/light/rings';
import {
  actor,
  between,
  perform,
  placed,
  type ActorState,
  type Beat,
} from '@engine/motion/timeline';
import type { SceneDef, SceneKit } from '@engine/types';
import { NEO_JACKET, ORACLE, POTENTIAL, SPOON_BOY } from '../figures/cast';
import { rabbitPoints } from '../lib/rabbit';
import { facing, nearer, travel } from '../lib/stage';

const W = 6.0;
const D = 4.4;
const H = 2.6;
const LOOP = 24;

/** The partition between the waiting room and the kitchen, and its doorway. */
const WALL_X = 2.6;
const DOOR = { y0: 1.0, y1: 1.95, z: 2.05 };

const WOOD: Tones = { red: 0.6, green: 0.4, black: 0.18 };
const WOOD_DARK: Tones = { red: 0.62, green: 0.42, black: 0.32 };
const COUNTER: Tones = { green: 0.62, blue: 0.2, black: 0.08 };
const TILE: Tones = { green: 0.5, blue: 0.2, black: 0.04 };
const ENAMEL: Tones = { black: 0.04, green: 0.03 };
const KITCHEN_WALL: Tones = { green: 0.38, red: 0.12, black: 0.06 };
const PAPERED: Tones = { green: 0.45, red: 0.2, black: 0.12 };
const LINO: Tones = { green: 0.3, red: 0.1, black: 0.08 };
const CARPET: Tones = { red: 0.45, green: 0.28, black: 0.22 };
const CURTAIN: Tones = { red: 0.12, green: 0.3 };

const STOVE = { x0: 4.55, x1: 5.3, d: 0.65, h: 0.92 };
const COUNTER_H = 0.9;

// ---- Where everyone is.
const STOOL: V3 = [3.55, 1.9, 0];
const NEO_SEAT: V3 = [STOOL[0], STOOL[1], 0.06];
const AT_STOVE: V3 = [4.92, 1.36, 0];
const BY_NEO: V3 = [4.17, 1.72, 0];
const TRAY_ON: V3 = [5.62, 0.33, COUNTER_H + 0.02];
const BOY: readonly [number, number] = [1.55, 2.75];
const GIRL: readonly [number, number] = [1.0, 1.95];
const KID_SOFA: V3 = [0.5, 2.45, -0.02];

const TO_STOVE = Math.PI;
const NEO_YAW = facing(STOOL, [4.6, 1.45]);
const TO_US = -Math.PI / 4;

/** Seconds in the Oracle's round: the oven, the tray, his face, the cookie. */
const OVEN = [1.0, 5.2] as const;
const TRAY = [3.2, 6.4] as const;
const COOKIE = [16.6, 22.2] as const;

// ---- Poses.
/** Bent to the oven, knees giving, both hands down at the door. */
const STOOP: Pose = pose({
  ...STAND,
  bend: 0.75,
  nod: 0.25,
  lHip: 0.55,
  rHip: 0.5,
  lKnee: 0.55,
  rKnee: 0.5,
  lAnkle: 0,
  rAnkle: 0,
  lSwing: 1.0,
  rSwing: 1.0,
  lElbow: 0.5,
  rElbow: 0.5,
});
/** Carrying the tray in both hands at the waist. */
const CARRY: Pose = pose({
  ...STAND,
  bend: 0.05,
  lSwing: 0.5,
  rSwing: 0.5,
  lElbow: 1.35,
  rElbow: 1.35,
  lOut: 0.2,
  rOut: 0.2,
  lTwist: 0.4,
  rTwist: 0.4,
});
/** One hand on her hip, the cigarette held up in the other. */
const EASY: Pose = pose({
  ...STAND,
  lSwing: 0.2,
  lOut: 0.6,
  lElbow: 1.7,
  lTwist: -0.8,
  rSwing: 0.6,
  rOut: 0.25,
  rElbow: 2.1,
  rWrist: -0.3,
});
const SMOKE_DRAW: Pose = pose({ ...EASY, rSwing: 0.95, rElbow: 2.35, nod: -0.05 });

const OB = ORACLE.body;
const NB = NEO_JACKET.body;
const neoJ = (q: Pose) => placedJoints(q, NEO_SEAT, NEO_YAW, NB);
const NEO_SAT: Pose = pose({
  ...SIT,
  bend: 0.12,
  lSwing: 0.45,
  rSwing: 0.45,
  lElbow: 1.1,
  rElbow: 1.1,
  lTwist: 0.5,
  rTwist: 0.5,
});
const NEO_UP: Pose = pose({ ...NEO_SAT, nod: -0.25 });
/** She tips his face up with a finger under his chin. */
const CHIN: V3 = (() => {
  const h = neoJ(NEO_UP).head;
  return [h[0] + 0.05, h[1] + 0.05, h[2] - 0.12];
})();
const LIFT_CHIN = reach(EASY, 'r', CHIN, {
  at: BY_NEO,
  yaw: facing(BY_NEO, STOOL),
  lean: true,
  ...(OB ? { body: OB } : {}),
});
/** The cookie passed between them, halfway. */
const HANDOVER: V3 = [(BY_NEO[0] + STOOL[0]) / 2 + 0.02, (BY_NEO[1] + STOOL[1]) / 2, 0.95];
const GIVE = reach(EASY, 'r', HANDOVER, {
  at: BY_NEO,
  yaw: facing(BY_NEO, STOOL),
  ...(OB ? { body: OB } : {}),
});
const TAKE = reach(NEO_SAT, 'l', HANDOVER, {
  at: NEO_SEAT,
  yaw: NEO_YAW,
  ...(NB ? { body: NB } : {}),
});
const MOUTH: V3 = (() => {
  const h = neoJ(NEO_SAT).head;
  return [h[0] + 0.07, h[1] + 0.07, h[2] - 0.08];
})();
const BITE = reach(NEO_SAT, 'l', MOUTH, {
  at: NEO_SEAT,
  yaw: NEO_YAW,
  ...(NB ? { body: NB } : {}),
});

/** Seated on the floor: lowered until the lowest of knees, feet and seat rests on it. */
function settle(q: Pose, x: number, y: number, yaw: number, body?: Body): V3 {
  const J = placedJoints(q, [x, y, 0], yaw, body);
  const low = Math.min(J.lKn[2], J.rKn[2], J.lAn[2], J.rAn[2], J.pelvis[2] - 0.1);
  return [x, y, 0.04 - low];
}
const CROSS_LEGGED: Pose = pose({
  ...SIT,
  bend: 0.25,
  nod: 0.2,
  lHip: 1.35,
  rHip: 1.35,
  lHipOut: 0.95,
  rHipOut: 0.95,
  lKnee: 2.45,
  rKnee: 2.45,
  lAnkle: 0.4,
  rAnkle: 0.4,
  lSwing: 0.9,
  lOut: 0.1,
  lElbow: 1.5,
  rSwing: 0.85,
  rOut: 0.1,
  rElbow: 1.45,
  lTwist: 0.6,
  rTwist: 0.6,
});
const BOY_AT = settle(CROSS_LEGGED, BOY[0], BOY[1], TO_US, SPOON_BOY.body);
const KNEEL: Pose = pose({
  ...CROUCH,
  bend: 0.1,
  lHip: 1.25,
  rHip: 1.25,
  lKnee: 2.6,
  rKnee: 2.6,
  lAnkle: 1.0,
  rAnkle: 1.0,
  lSwing: 0.95,
  rSwing: 0.95,
  lOut: 0.25,
  rOut: 0.25,
  lElbow: 0.9,
  rElbow: 0.9,
  lWrist: -0.6,
  rWrist: -0.6,
  dz: 0,
});
const GIRL_YAW = facing(GIRL, BOY) - 0.6;
const GIRL_AT = settle(KNEEL, GIRL[0], GIRL[1], GIRL_YAW, POTENTIAL.body);

// ---- Furniture.
/** A cabinet run with doors on its front, a green top, and knobs. */
function cabinets(kit: SceneKit, x0: number, x1: number, doors: number): void {
  const d = 0.62;
  kit.box(x0, 0, 0, x1, d, 0.1, { black: 0.55, red: 0.2 }, { outline: 0.4 });
  kit.box(
    x0,
    0,
    0.1,
    x1,
    d - 0.02,
    COUNTER_H,
    { top: WOOD, left: WOOD, right: WOOD_DARK },
    { outline: 0.5 },
  );
  kit.box(x0 - 0.01, 0, COUNTER_H, x1 + 0.01, d + 0.02, COUNTER_H + 0.04, COUNTER, {
    outline: 0.5,
  });
  const { iso } = kit;
  const yf = d - 0.019;
  for (let i = 0; i < doors; i++) {
    const a = x0 + ((x1 - x0) * i) / doors + 0.03;
    const b = x0 + ((x1 - x0) * (i + 1)) / doors - 0.03;
    kit.face(
      [iso.p(b, yf, 0.15), iso.p(a, yf, 0.15), iso.p(a, yf, 0.62), iso.p(b, yf, 0.62)],
      WOOD_DARK,
      {
        outline: 0.4,
      },
    );
    kit.face(
      [iso.p(b, yf, 0.68), iso.p(a, yf, 0.68), iso.p(a, yf, 0.84), iso.p(b, yf, 0.84)],
      WOOD_DARK,
      {
        outline: 0.4,
      },
    );
    const [kx, ky] = iso.p(i % 2 ? a + 0.05 : b - 0.05, yf, 0.55);
    kit.face(ellipsePoints(kx, ky, 0.7, 0.7, 6), { black: 0.7 }, { outline: 0 });
    const [dx, dy] = iso.p((a + b) / 2, yf, 0.78);
    kit.face(ellipsePoints(dx, dy, 0.6, 0.6, 6), { black: 0.7 }, { outline: 0 });
  }
}

/** Wall cupboards hung over the counter. */
function wallCupboards(
  kit: SceneKit,
  x0: number,
  x1: number,
  z0: number,
  z1: number,
  doors: number,
): void {
  const { iso } = kit;
  const d = 0.34;
  kit.box(x0, 0, z0, x1, d, z1, { top: WOOD, left: WOOD, right: WOOD_DARK }, { outline: 0.5 });
  for (let i = 0; i < doors; i++) {
    const a = x0 + ((x1 - x0) * i) / doors + 0.03;
    const b = x0 + ((x1 - x0) * (i + 1)) / doors - 0.03;
    kit.face(
      [
        iso.p(b, d + 0.001, z0 + 0.05),
        iso.p(a, d + 0.001, z0 + 0.05),
        iso.p(a, d + 0.001, z1 - 0.05),
        iso.p(b, d + 0.001, z1 - 0.05),
      ],
      WOOD_DARK,
      { outline: 0.35 },
    );
    const [kx, ky] = iso.p(i % 2 ? a + 0.05 : b - 0.05, d + 0.002, z0 + 0.12);
    kit.face(ellipsePoints(kx, ky, 0.6, 0.6, 6), { black: 0.7 }, { outline: 0 });
  }
}

/** The white enamel range with its backguard of dials; the oven door is drawn by its own layer. */
function stove(kit: SceneKit): void {
  const { iso } = kit;
  const { x0, x1, d, h } = STOVE;
  kit.box(
    x0,
    0,
    0,
    x1,
    d,
    h,
    { top: ENAMEL, left: ENAMEL, right: { black: 0.12, green: 0.04 } },
    { outline: 0.6 },
  );
  kit.box(
    x0,
    0,
    h,
    x1,
    0.09,
    h + 0.3,
    { top: ENAMEL, left: ENAMEL, right: { black: 0.12 } },
    { outline: 0.5 },
  );
  for (let i = 0; i < 5; i++) {
    const [dx, dy] = iso.p(x0 + 0.1 + i * 0.14, 0.091, h + 0.15);
    kit.face(ellipsePoints(dx, dy, 0.9, 0.9, 8), { black: 0.6 }, { outline: 0.2 });
  }
  for (const [bx, by] of [
    [x0 + 0.2, 0.25],
    [x1 - 0.2, 0.25],
    [x0 + 0.2, 0.5],
    [x1 - 0.2, 0.5],
  ] as const)
    kit.face(iso.circle([bx, by, h + 0.002], 0.08, 'xy', 14), { black: 0.75 }, { outline: 0.3 });
  // A pot on the back burner and a kettle at the front.
  kit.box(
    x1 - 0.32,
    0.12,
    h,
    x1 - 0.08,
    0.36,
    h + 0.18,
    { black: 0.25, blue: 0.15 },
    { outline: 0.5 },
  );
  kit.face(
    iso.circle([x0 + 0.2, 0.5, h + 0.12], 0.09, 'xy', 14),
    { red: 0.5, black: 0.1 },
    { outline: 0.5 },
  );
  kit.box(
    x0 + 0.13,
    0.43,
    h,
    x0 + 0.27,
    0.57,
    h + 0.12,
    { red: 0.5, black: 0.1 },
    { outline: 0.5 },
  );
  // The drawer under the oven and the handle bar across the top of the door.
  kit.face(
    [
      iso.p(x1 - 0.04, d + 0.001, 0.03),
      iso.p(x0 + 0.04, d + 0.001, 0.03),
      iso.p(x0 + 0.04, d + 0.001, 0.12),
      iso.p(x1 - 0.04, d + 0.001, 0.12),
    ],
    { black: 0.12 },
    { outline: 0.35 },
  );
}

/** The oven door, shut or let down on its hinge; open, the lit oven shows inside. */
function ovenDoor(kit: SceneKit, open: number): void {
  const { iso } = kit;
  const { x0, x1, d } = STOVE;
  const a = x0 + 0.06;
  const b = x1 - 0.06;
  const z0 = 0.15;
  const hgt = 0.6;
  if (open > 0.05) {
    kit.face(
      [iso.p(b, d, z0), iso.p(a, d, z0), iso.p(a, d, z0 + hgt), iso.p(b, d, z0 + hgt)],
      { black: 0.75, red: 0.35 },
      { outline: 0.4 },
    );
    kit.line([iso.p(b - 0.05, d - 0.2, 0.42), iso.p(a + 0.05, d - 0.2, 0.42)], 0.5, {
      amp: 0,
      ink: 'red',
    });
  }
  const ang = open * (Math.PI / 2);
  const top = (x: number): Pt => iso.p(x, d + Math.sin(ang) * hgt, z0 + Math.cos(ang) * hgt);
  kit.face([iso.p(b, d + 0.002, z0), iso.p(a, d + 0.002, z0), top(a), top(b)], ENAMEL, {
    outline: 0.5,
  });
  // The window in the door, and its handle.
  const m = (u: number, v: number): Pt =>
    iso.p(b + (a - b) * u, d + 0.003 + Math.sin(ang) * hgt * v, z0 + Math.cos(ang) * hgt * v);
  kit.face(
    [m(0.2, 0.3), m(0.8, 0.3), m(0.8, 0.75), m(0.2, 0.75)],
    { black: 0.65, blue: 0.2 },
    { outline: 0.3 },
  );
  kit.line([m(0.1, 0.92), m(0.9, 0.92)], 1.0, { amp: 0, taper: 0 });
}

/** The baking sheet: a dozen cookies, one of them shaped like a rabbit. */
function tray(kit: SceneKit, at: V3, yaw: number): void {
  const { iso, print } = kit;
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const p = (u: number, v: number, z = 0) =>
    iso.p(at[0] + u * c - v * s, at[1] + u * s + v * c, at[2] + z);
  kit.face(
    [p(-0.2, -0.15), p(0.2, -0.15), p(0.2, 0.15), p(-0.2, 0.15)],
    { black: 0.3, blue: 0.1 },
    { outline: 0.5 },
  );
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 3; j++) {
      const [x, y] = p(-0.15 + i * 0.1, -0.1 + j * 0.1, 0.01);
      if (i === 2 && j === 1) {
        // The rabbit cookie: pale dough in the shape of a sitting rabbit.
        const pts = rabbitPoints(x - 1.6, y - 1.8, 3.2);
        print.fill(polyPath(pts), { red: 0.18, green: 0.15 });
        kit.line([...pts, pts[0]!], 0.2, { amp: 0, taper: 0 });
        continue;
      }
      kit.face(
        ellipsePoints(x, y, 1.5, 0.95, 9),
        { red: 0.4, green: 0.32, black: 0.05 },
        { outline: 0.25 },
      );
    }
}

/** A wooden stool: round seat on four splayed legs, top at 0.5 m. */
function stool(kit: SceneKit): void {
  const { iso } = kit;
  const [x, y] = STOOL;
  for (const a of [0.4, 2.0, 3.6, 5.1]) {
    const fx = x + Math.cos(a) * 0.17;
    const fy = y + Math.sin(a) * 0.17;
    kit.line([iso.p(x + Math.cos(a) * 0.1, y + Math.sin(a) * 0.1, 0.47), iso.p(fx, fy, 0)], 1.3, {
      amp: 0,
      taper: 0.2,
    });
  }
  kit.face(iso.circle([x, y, 0.5], 0.17, 'xy', 18), WOOD, { outline: 0.5 });
}

/** Something small held at a hand: a cigarette, a cookie, a spoon. */
function handPoint(kit: SceneKit, s: ActorState, side: 'l' | 'r'): V3 {
  const J = placed(kit, s).sk.J;
  const t = J[`${side}Tip`];
  const w = J[`${side}Wr`];
  return [s.at[0] + (t[0] + w[0]) / 2, s.at[1] + (t[1] + w[1]) / 2, s.at[2] + (t[2] + w[2]) / 2];
}

function cigarette(kit: SceneKit, at: V3, t: number): void {
  const { iso, print } = kit;
  const a = iso.p(at[0], at[1], at[2]);
  const b = iso.p(at[0] + 0.05, at[1] + 0.03, at[2] + 0.03);
  kit.line([a, b], 0.7, { amp: 0, taper: 0, ink: 'black' });
  print.fill(polyPath(ellipsePoints(b[0], b[1], 0.5, 0.5, 6)), { red: 0.9 });
  // Smoke curling up off the end.
  const pts: Pt[] = [];
  for (let i = 0; i < 9; i++) {
    const z = i * 0.06;
    pts.push(
      iso.p(
        at[0] + 0.05 + Math.sin(t * 2.2 + i * 0.9) * 0.025 * (1 + i * 0.3),
        at[1] + 0.03,
        at[2] + 0.04 + z,
      ),
    );
  }
  kit.line(pts, 0.35, { amp: 0.1, taper: 0.9, ink: 'blue' });
}

function cookie(kit: SceneKit, at: V3, bitten = false): void {
  const [x, y] = kit.iso.p(at[0], at[1], at[2]);
  kit.face(
    ellipsePoints(x, y, 1.6, 1.1, 10),
    { red: 0.4, green: 0.32, black: 0.05 },
    { outline: 0.3 },
  );
  if (bitten) kit.print.erase(polyPath(ellipsePoints(x + 1.3, y - 0.6, 0.9, 0.8, 8)));
}

const oracleBeats: Beat[] = [
  { t: 0, pose: EASY, at: AT_STOVE, yaw: TO_STOVE - 0.5 },
  { t: 0.8, pose: STAND, yaw: TO_STOVE },
  { t: OVEN[0] + 0.4, pose: STOOP },
  { t: TRAY[0] - 0.2, pose: STOOP },
  { t: TRAY[0] + 0.6, pose: CARRY },
  ...travel(AT_STOVE, [5.5, 1.1, 0], TRAY[0] + 0.7, TRAY[0] + 1.6, {
    upper: CARRY,
    yaw: TO_STOVE + 0.6,
  }),
  { t: TRAY[1] - 0.6, pose: { ...CARRY, bend: 0.3 }, at: [5.5, 1.1, 0], yaw: TO_STOVE + 0.3 },
  { t: TRAY[1], pose: STAND },
  ...travel([5.5, 1.1, 0], AT_STOVE, TRAY[1] + 0.2, TRAY[1] + 1.0),
  { t: 7.6, pose: EASY, at: AT_STOVE, yaw: facing(AT_STOVE, STOOL) },
  { t: 8.6, pose: SMOKE_DRAW },
  { t: 9.4, pose: EASY },
  ...travel(AT_STOVE, BY_NEO, 10.0, 11.2),
  { t: 11.5, pose: EASY, at: BY_NEO, yaw: facing(BY_NEO, STOOL) },
  { t: 12.2, pose: LIFT_CHIN },
  { t: 14.0, pose: LIFT_CHIN },
  { t: 14.6, pose: EASY },
  { t: 15.3, pose: SMOKE_DRAW },
  { t: 15.9, pose: EASY },
  { t: COOKIE[0], pose: GIVE },
  { t: COOKIE[0] + 1.2, pose: GIVE },
  { t: COOKIE[0] + 1.8, pose: EASY },
  { t: 19.6, pose: { ...EASY, turn: 0.2 } },
  ...travel(BY_NEO, AT_STOVE, 20.4, 21.8),
  { t: 22.4, pose: EASY, at: AT_STOVE, yaw: TO_STOVE - 0.5 },
  { t: LOOP, pose: EASY },
];
const neoBeats: Beat[] = [
  { t: 0, pose: NEO_SAT, at: NEO_SEAT, yaw: NEO_YAW },
  { t: 2.0, pose: { ...NEO_SAT, turn: -0.3 } },
  { t: 4.5, pose: { ...NEO_SAT, turn: 0.15 } },
  { t: 7.0, pose: NEO_SAT },
  { t: 10.6, pose: { ...NEO_SAT, turn: 0.25 } },
  { t: 12.2, pose: NEO_UP },
  { t: 14.0, pose: NEO_UP },
  { t: 14.7, pose: NEO_SAT },
  { t: COOKIE[0] + 0.3, pose: TAKE },
  { t: COOKIE[0] + 1.2, pose: TAKE },
  { t: COOKIE[0] + 2.2, pose: BITE },
  { t: COOKIE[0] + 3.0, pose: { ...TAKE, lSwing: 0.7 } },
  { t: COOKIE[0] + 4.2, pose: BITE },
  { t: COOKIE[1], pose: NEO_SAT },
  { t: LOOP, pose: NEO_SAT },
];
const oracleTrack = perform(ORACLE, oracleBeats, LOOP);
const neoTrack = perform(NEO_JACKET, neoBeats, LOOP);

/**
 * The Oracle's apartment as the film has it: the waiting room of potentials and, through the
 * door under the TEMET NOSCE plaque, her small green kitchen with its orange wood cupboards and
 * white range. She takes the cookies out of the oven, smokes, tips Neo's chin up to look at
 * him, and hands him a cookie. Through the door the spoon boy bends a spoon and a girl keeps
 * wooden blocks turning in the air; the vase lies in pieces by the door. The rabbit is one of
 * the cookies on the tray.
 */
export const oraclesKitchen: SceneDef = {
  id: 'oracles-kitchen',
  room: { w: W, d: D, h: H },
  k: 52,
  seed: 1801,
  loop: LOOP,
  poster: 12.6,
  draw(kit) {
    const { iso, print } = kit;
    const t = 0.16;
    // ---- Shell.
    kit.face([iso.p(-t, D, -0.4), iso.p(W, D, -0.4), iso.p(W, D, 0), iso.p(-t, D, 0)], {
      green: 0.5,
      black: 0.4,
    });
    kit.face([iso.p(W, -t, -0.4), iso.p(W, D, -0.4), iso.p(W, D, 0), iso.p(W, -t, 0)], {
      green: 0.5,
      black: 0.55,
    });
    // Worn carpet in the waiting room, linoleum in the kitchen.
    kit.face(iso.floor(0, 0, WALL_X, D), CARPET);
    const lino = iso.floor(WALL_X, 0, W, D);
    kit.face(lino, LINO);
    for (let x = WALL_X + 0.3; x < W; x += 0.3)
      kit.line([iso.p(x, 0, 0.002), iso.p(x, D, 0.002)], 0.2, { amp: 0, taper: 0 });
    for (let y = 0.3; y < D; y += 0.3)
      kit.line([iso.p(WALL_X, y, 0.002), iso.p(W, y, 0.002)], 0.2, { amp: 0, taper: 0 });
    kit.face(iso.wallX(0, 0, WALL_X, 0, H), PAPERED);
    kit.face(iso.wallX(0, WALL_X, W, 0, H), KITCHEN_WALL);
    kit.face(iso.wallY(0, 0, D, 0, H), { ...PAPERED, black: 0.2 });
    // A small sprig in the wallpaper of the waiting room.
    for (let x = 0.2; x < WALL_X; x += 0.32)
      for (let z = 0.3; z < H; z += 0.36) {
        const [px, py] = iso.p(x + ((z * 10) % 2 ? 0.16 : 0), 0.002, z);
        print.ink(polyPath(ellipsePoints(px, py, 0.5, 0.7, 6)), 'red', 0.5);
      }
    for (let y = 0.2; y < D; y += 0.32)
      for (let z = 0.3; z < H; z += 0.36) {
        const [px, py] = iso.p(0.002, y + ((z * 10) % 2 ? 0.16 : 0), z);
        print.ink(polyPath(ellipsePoints(px, py, 0.5, 0.7, 6)), 'red', 0.5);
      }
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
      green: 0.5,
      black: 0.55,
    });
    kit.face([iso.p(-t, D, 0), iso.p(0, D, 0), iso.p(0, D, H), iso.p(-t, D, H)], {
      green: 0.5,
      black: 0.4,
    });

    // ---- The waiting room: a dresser of knick-knacks, a lamp, the sofa, a rug, the door out.
    kit.box(
      0.25,
      0,
      0,
      1.35,
      0.42,
      0.85,
      { top: WOOD_DARK, left: WOOD_DARK, right: { ...WOOD_DARK, black: 0.45 } },
      { outline: 0.5 },
    );
    kit.box(
      0.3,
      0,
      0.85,
      1.3,
      0.28,
      1.95,
      { top: WOOD_DARK, left: { ...WOOD_DARK, black: 0.5 }, right: { ...WOOD_DARK, black: 0.55 } },
      { outline: 0.5 },
    );
    for (const z of [1.2, 1.55])
      kit.line([iso.p(0.32, 0.28, z), iso.p(1.28, 0.28, z)], 0.6, { amp: 0, taper: 0 });
    for (let i = 0; i < 9; i++) {
      const x = 0.4 + i * 0.1;
      const z = i < 5 ? 0.88 : 1.23;
      const hgt = 0.1 + ((i * 37) % 7) * 0.025;
      kit.box(
        x,
        0.08,
        z,
        x + 0.06,
        0.16,
        z + hgt,
        i % 3 === 0
          ? { red: 0.5, black: 0.1 }
          : i % 3 === 1
            ? { blue: 0.4 }
            : { green: 0.3, red: 0.3 },
        { outline: 0.3 },
      );
    }
    // A fringed lamp at the end of the dresser.
    kit.box(1.18, 0.15, 0.85, 1.24, 0.21, 1.15, { black: 0.5 }, { outline: 0.3 });
    kit.face(
      [
        iso.p(1.05, 0.18, 1.15),
        iso.p(1.37, 0.18, 1.15),
        iso.p(1.3, 0.18, 1.35),
        iso.p(1.12, 0.18, 1.35),
      ],
      { red: 0.3, green: 0.15 },
      { outline: 0.4 },
    );
    // A picture over the sofa.
    kit.face(
      [
        iso.p(0.002, 1.55, 1.35),
        iso.p(0.002, 2.45, 1.35),
        iso.p(0.002, 2.45, 1.95),
        iso.p(0.002, 1.55, 1.95),
      ],
      { green: 0.3, blue: 0.2, red: 0.2 },
      { outline: 0.7 },
    );
    // The door out to the hall.
    kit.face(
      [
        iso.p(0.002, 3.5, 0),
        iso.p(0.002, 4.3, 0),
        iso.p(0.002, 4.3, 2.05),
        iso.p(0.002, 3.5, 2.05),
      ],
      WOOD_DARK,
      { outline: 0.7 },
    );
    // The rug the potentials play on.
    kit.face(
      ellipsePoints(...iso.p(1.45, 2.3, 0.003), 46, 23, 30),
      { red: 0.6, blue: 0.2, black: 0.1 },
      { outline: 0.6 },
    );
    kit.face(
      ellipsePoints(...iso.p(1.45, 2.3, 0.004), 38, 19, 30),
      { red: 0.35, green: 0.3, black: 0.05 },
      { outline: 0.4 },
    );
    // The sofa against the side wall.
    kit.box(
      0,
      1.35,
      0,
      0.82,
      3.1,
      0.42,
      {
        top: { red: 0.4, green: 0.5, black: 0.15 },
        left: { red: 0.45, green: 0.5, black: 0.25 },
        right: { red: 0.45, green: 0.5, black: 0.35 },
      },
      { outline: 0.5 },
    );
    kit.box(
      0,
      1.35,
      0.42,
      0.25,
      3.1,
      0.95,
      { red: 0.45, green: 0.5, black: 0.25 },
      { outline: 0.5 },
    );
    for (const y of [1.35, 2.9])
      kit.box(
        0,
        y,
        0.42,
        0.82,
        y + 0.2,
        0.65,
        { red: 0.45, green: 0.5, black: 0.25 },
        { outline: 0.5 },
      );
    // The spoons, scattered round where the boy sits, and the blocks not in the air.
    for (let i = 0; i < 9; i++) {
      const a = i * 0.7 + 0.3;
      const r = 0.32 + (i % 3) * 0.08;
      const x = BOY[0] + Math.cos(a) * r;
      const y = BOY[1] + Math.sin(a) * r;
      const p = iso.p(x, y, 0.006);
      const q = iso.p(x + Math.cos(a + 1.2) * 0.12, y + Math.sin(a + 1.2) * 0.12, 0.006);
      kit.line([p, q], 0.5, { amp: 0, taper: 0, ink: 'black' });
      kit.face(
        ellipsePoints(q[0], q[1], 0.9, 0.55, 8, i * 0.4),
        { black: 0.35, blue: 0.2 },
        { outline: 0.25 },
      );
      if (i % 2) kit.line([p, iso.p(x + 0.03, y - 0.05, 0.03)], 0.5, { amp: 0, taper: 0 });
    }
    for (const [x, y] of [
      [0.75, 1.75],
      [0.85, 1.85],
      [1.6, 1.25],
    ] as const)
      kit.box(x, y, 0, x + 0.07, y + 0.07, 0.07, { red: 0.5, green: 0.3 }, { outline: 0.3 });

    // ---- The kitchen along the back wall: fridge, counter under the window, range, counter.
    // The tiled splashback and the window with its yellow curtains.
    kit.face(
      [
        iso.p(3.45, 0.002, COUNTER_H),
        iso.p(W, 0.002, COUNTER_H),
        iso.p(W, 0.002, 1.45),
        iso.p(3.45, 0.002, 1.45),
      ],
      TILE,
      { outline: 0.4 },
    );
    for (let x = 3.45; x < W; x += 0.11)
      kit.line([iso.p(x, 0.003, COUNTER_H), iso.p(x, 0.003, 1.45)], 0.15, { amp: 0, taper: 0 });
    for (let z = COUNTER_H + 0.11; z < 1.45; z += 0.11)
      kit.line([iso.p(3.45, 0.003, z), iso.p(W, 0.003, z)], 0.15, { amp: 0, taper: 0 });
    const win = { x0: 3.6, x1: 4.4, z0: 1.15, z1: 2.1 };
    kit.face(
      [
        iso.p(win.x0, 0.004, win.z0),
        iso.p(win.x1, 0.004, win.z0),
        iso.p(win.x1, 0.004, win.z1),
        iso.p(win.x0, 0.004, win.z1),
      ],
      { blue: 0.08, green: 0.06 },
      { outline: 0.8 },
    );
    // Burglar bars, as on the set, and the light they let in.
    for (let x = win.x0 + 0.1; x < win.x1; x += 0.1)
      kit.line([iso.p(x, 0.005, win.z0), iso.p(x, 0.005, win.z1)], 0.4, { amp: 0, taper: 0 });
    kit.line([iso.p(win.x0, 0.005, 1.62), iso.p(win.x1, 0.005, 1.62)], 0.6, { amp: 0, taper: 0 });
    steppedLight(
      print,
      2,
      (i) => [
        iso.p(3.7 + i * 0.1, 0.7, 0),
        iso.p(4.45 - i * 0.1, 0.7, 0),
        iso.p(4.8 - i * 0.15, 2.5 - i * 0.4, 0),
        iso.p(3.9 + i * 0.15, 2.5 - i * 0.4, 0),
      ],
      (i, n) => lightTones(LINO, { green: 0.12, red: 0.04 }, (i + 1) / n),
      { knockout: true, clip: polyPath(lino), seed: kit.seed() },
    );
    cabinets(kit, 3.45, STOVE.x0, 2);
    // The sink set into the counter under the window, a tap over it.
    kit.face(
      iso.floor(3.7, 0.12, 4.25, 0.5, COUNTER_H + 0.041),
      { black: 0.25, blue: 0.15 },
      { outline: 0.5 },
    );
    kit.line(
      [
        iso.p(3.97, 0.06, COUNTER_H + 0.04),
        iso.p(3.97, 0.06, COUNTER_H + 0.28),
        iso.p(3.97, 0.2, COUNTER_H + 0.26),
      ],
      0.8,
      { amp: 0, taper: 0 },
    );
    stove(kit);
    cabinets(kit, STOVE.x1, W, 2);
    // Canisters and a radio along the counter.
    for (const [i, x] of [3.5, 3.58].entries())
      kit.box(
        x,
        0.06,
        COUNTER_H + 0.04,
        x + 0.07,
        0.13,
        COUNTER_H + 0.2 - i * 0.04,
        { red: 0.5, black: 0.05 },
        { outline: 0.3 },
      );
    kit.box(
      5.4,
      0.05,
      COUNTER_H + 0.04,
      5.7,
      0.17,
      COUNTER_H + 0.2,
      { black: 0.3, red: 0.2 },
      { outline: 0.4 },
    );
    wallCupboards(kit, STOVE.x0 - 0.05, W, 1.5, 2.25, 4);
    // The fridge with its magnets and notes.
    kit.box(
      2.75,
      0,
      0,
      3.42,
      0.68,
      1.68,
      {
        top: { green: 0.12, red: 0.06 },
        left: { green: 0.12, red: 0.06 },
        right: { green: 0.2, black: 0.08 },
      },
      { outline: 0.6 },
    );
    kit.line([iso.p(3.42, 0.69, 1.12), iso.p(2.75, 0.69, 1.12)], 0.6, { amp: 0, taper: 0 });
    kit.line([iso.p(3.32, 0.69, 1.25), iso.p(3.32, 0.69, 1.5)], 1.1, { amp: 0, taper: 0 });
    kit.line([iso.p(3.32, 0.69, 0.75), iso.p(3.32, 0.69, 1.0)], 1.1, { amp: 0, taper: 0 });
    for (let i = 0; i < 12; i++) {
      const x = 2.82 + ((i * 41) % 53) / 100;
      const z = 0.5 + ((i * 29) % 110) / 100;
      const [mx, my] = iso.p(x, 0.682, z);
      const ink: Tones =
        i % 3 === 0 ? { red: 0.8 } : i % 3 === 1 ? { blue: 0.7 } : { green: 0.6, red: 0.4 };
      if (i % 4 === 0)
        kit.face(
          [
            [mx - 1.5, my - 2],
            [mx + 1.5, my - 1.2],
            [mx + 1.5, my + 2],
            [mx - 1.5, my + 1.2],
          ],
          { black: 0.04 },
          { outline: 0.3 },
        );
      kit.face(ellipsePoints(mx, my - 1.5, 0.8, 0.8, 6), ink, { outline: 0 });
    }

    // ---- The partition, its doorway, the plaque over it, the plate rack, the broken vase.
    const pw = 0.12;
    const wallTone = {
      top: { black: 1 },
      left: KITCHEN_WALL,
      right: { ...KITCHEN_WALL, black: 0.15 },
    };
    kit.box(WALL_X - pw / 2, 0, 0, WALL_X + pw / 2, DOOR.y0, H, wallTone, { outline: 0.6 });
    kit.box(WALL_X - pw / 2, DOOR.y0, DOOR.z, WALL_X + pw / 2, DOOR.y1, H, wallTone, {
      outline: 0.6,
    });
    // Nearer than the door the partition is cut away, as a dollhouse would be; only the jamb stands.
    kit.box(WALL_X - pw / 2, DOOR.y1, 0, WALL_X + pw / 2, DOOR.y1 + 0.08, DOOR.z, WOOD_DARK, {
      outline: 0.5,
    });
    const xf = WALL_X + pw / 2 + 0.002;
    // TEMET NOSCE, carved in a wooden plaque over the kitchen door.
    kit.face(
      [
        iso.p(xf, DOOR.y0 + 0.08, DOOR.z + 0.1),
        iso.p(xf, DOOR.y1 - 0.08, DOOR.z + 0.1),
        iso.p(xf, DOOR.y1 - 0.08, DOOR.z + 0.38),
        iso.p(xf, DOOR.y0 + 0.08, DOOR.z + 0.38),
      ],
      WOOD_DARK,
      { outline: 0.6 },
    );
    for (let i = 0; i < 10; i++) {
      if (i === 5) continue;
      const y = DOOR.y0 + 0.16 + i * 0.065;
      kit.line([iso.p(xf, y, DOOR.z + 0.18), iso.p(xf, y + 0.03, DOOR.z + 0.3)], 0.45, {
        amp: 0.1,
        taper: 0.3,
        ink: 'black',
      });
    }
    // The vase in pieces where his elbow sent it, and its flowers.
    const vase: V3 = [2.95, 2.15, 0];
    kit.box(
      vase[0] - 0.18,
      vase[1] + 0.25,
      0,
      vase[0] + 0.12,
      vase[1] + 0.55,
      0.62,
      { top: WOOD, left: WOOD_DARK, right: WOOD_DARK },
      { outline: 0.5 },
    );
    for (let i = 0; i < 7; i++) {
      const a = i * 0.9;
      const [sx, sy] = iso.p(
        vase[0] + Math.cos(a) * (0.08 + (i % 3) * 0.06),
        vase[1] + Math.sin(a) * 0.12,
        0.005,
      );
      kit.face(
        [
          [sx, sy],
          [sx + 2.2, sy + 0.4],
          [sx + 1.2, sy + 1.6],
        ],
        { blue: 0.5, black: 0.1 },
        { outline: 0.25 },
      );
    }
    for (let i = 0; i < 4; i++) {
      const p = iso.p(vase[0] + 0.1 + i * 0.07, vase[1] - 0.1 + i * 0.05, 0.01);
      kit.line([p, iso.p(vase[0] + 0.32 + i * 0.07, vase[1] + 0.05 + i * 0.05, 0.01)], 0.4, {
        amp: 0.1,
        ink: 'green',
      });
      kit.face(ellipsePoints(p[0], p[1], 1.4, 1.0, 7), { red: 0.75 }, { outline: 0.2 });
    }
    stool(kit);
  },
  motion: [
    // The curtains stir in the draught from the window.
    {
      fps: 8,
      period: 6,
      draw(kit, t) {
        const { iso } = kit;
        const sway = Math.sin((t / 6) * Math.PI * 2) * 0.04;
        for (const [x0, x1] of [
          [3.55, 3.85],
          [4.15, 4.45],
        ] as const) {
          const pts: Pt[] = [
            iso.p(x0, 0.03, 2.15),
            iso.p(x1, 0.03, 2.15),
            iso.p(x1 + (x0 < 4 ? sway : -sway) * 0.5, 0.06, 1.55),
            iso.p(x1 + (x0 < 4 ? sway : -sway), 0.08, 1.1),
            iso.p(x0 + (x0 < 4 ? sway : -sway), 0.08, 1.1),
          ];
          kit.face(pts, CURTAIN, { outline: 0.5 });
          for (let i = 1; i < 4; i++) {
            const u = x0 + ((x1 - x0) * i) / 4;
            kit.line([iso.p(u, 0.03, 2.12), iso.p(u + sway, 0.08, 1.12)], 0.3, { amp: 0.05 });
          }
        }
        kit.face(
          [
            iso.p(3.5, 0.03, 2.15),
            iso.p(4.5, 0.03, 2.15),
            iso.p(4.5, 0.03, 2.22),
            iso.p(3.5, 0.03, 2.22),
          ],
          WOOD,
          { outline: 0.4 },
        );
      },
    },
    // Steam off the pot, the oven door, the tray waiting on the counter.
    {
      fps: 10,
      draw(kit, t) {
        const open = between(t, OVEN[0], OVEN[0] + 0.6) * (1 - between(t, OVEN[1] - 0.6, OVEN[1]));
        ovenDoor(kit, open);
        if (t > TRAY[1]) tray(kit, TRAY_ON, 0);
        const { iso } = kit;
        for (let k = 0; k < 3; k++) {
          const ph = (t * 0.6 + k / 3) % 1;
          const pts: Pt[] = [];
          for (let i = 0; i < 6; i++)
            pts.push(
              iso.p(
                STOVE.x1 - 0.2 + Math.sin(ph * 6 + i + k) * 0.03,
                0.24,
                STOVE.h + 0.2 + ph * 0.25 + i * 0.05,
              ),
            );
          kit.line(pts, 0.35 * (1 - ph), { amp: 0.15, taper: 0.8, ink: 'blue' });
        }
      },
    },
    // The girl keeps the blocks turning in a ring over her open hands.
    actor(
      POTENTIAL,
      [
        { t: 0, pose: KNEEL, at: GIRL_AT, yaw: GIRL_YAW },
        { t: 3, pose: { ...KNEEL, nod: 0.15 } },
        { t: 6, pose: KNEEL },
      ],
      {
        period: 6,
        fps: 10,
        after: (kit, t) => {
          const c = 0.4 + 0.05 * Math.sin((t / 6) * Math.PI * 4);
          for (let i = 0; i < 5; i++) {
            const a = (t / 6) * Math.PI * 2 + (i / 5) * Math.PI * 2;
            const x = GIRL[0] + 0.25 + Math.cos(a) * 0.2;
            const y = GIRL[1] + 0.25 + Math.sin(a) * 0.2;
            const z = c + 0.08 * Math.sin(a * 2);
            kit.box(
              x,
              y,
              z,
              x + 0.06,
              y + 0.06,
              z + 0.06,
              i % 2 ? { red: 0.6, green: 0.2 } : { blue: 0.5, green: 0.2 },
              { outline: 0.3 },
            );
          }
        },
      },
    ),
    // The spoon boy, the spoon held up in front of him, bending and straightening.
    actor(
      SPOON_BOY,
      [
        { t: 0, pose: CROSS_LEGGED, at: BOY_AT, yaw: TO_US },
        { t: 2.5, pose: { ...CROSS_LEGGED, nod: 0.3 } },
        { t: 5, pose: CROSS_LEGGED },
      ],
      {
        period: 5,
        fps: 10,
        after: (kit, t, s) => {
          const p = handPoint(kit, s, 'r');
          const bend = Math.sin((t / 5) * Math.PI) ** 2;
          const { iso } = kit;
          const base = iso.p(p[0], p[1], p[2] - 0.02);
          const mid = iso.p(p[0], p[1], p[2] + 0.07);
          const tip = iso.p(p[0] + 0.07 * bend, p[1] + 0.07 * bend, p[2] + 0.14 - 0.05 * bend);
          kit.line([base, mid, tip], 0.55, { amp: 0, taper: 0, ink: 'black' });
          kit.face(
            ellipsePoints(tip[0], tip[1], 1.0, 1.4, 8),
            { black: 0.3, blue: 0.25 },
            { outline: 0.3 },
          );
        },
      },
    ),
    // A third potential on the sofa, watching the blocks.
    actor(
      POTENTIAL,
      [
        { t: 0, pose: { ...SIT, turn: 0.2 }, at: KID_SOFA, yaw: facing(KID_SOFA, GIRL) + 0.4 },
        { t: 4, pose: { ...SIT, turn: -0.2 } },
        { t: 8, pose: { ...SIT, turn: 0.2 } },
      ],
      { period: 8, fps: 6 },
    ),
    // The Oracle: the oven, the tray, a cigarette, his chin, the cookie.
    actor(ORACLE, oracleBeats, {
      after: (kit, t, s) => {
        if (t > TRAY[0] && t < TRAY[1]) {
          const l = handPoint(kit, s, 'l');
          const r = handPoint(kit, s, 'r');
          tray(kit, [(l[0] + r[0]) / 2, (l[1] + r[1]) / 2, (l[2] + r[2]) / 2], s.yaw);
        }
        if (t > 7.2 || t < 0.8) {
          const hand =
            t > COOKIE[0] - 0.4 && t < COOKIE[0] + 1.5 ? 'l' : t > 12.0 && t < 14.4 ? 'l' : 'r';
          cigarette(kit, handPoint(kit, s, hand), t);
        }
        if (t > COOKIE[0] - 0.6 && t < COOKIE[0] + 0.9) cookie(kit, handPoint(kit, s, 'r'));
      },
      cover: (kit, t, s) => nearer(kit, t, s.at, [neoTrack]),
    }),
    // Neo on the stool: he watches her, lets her look at him, takes the cookie, eats it.
    actor(NEO_JACKET, neoBeats, {
      before: (kit) => stool(kit),
      after: (kit, t, s) => {
        if (t > COOKIE[0] + 0.9 && t < COOKIE[1])
          cookie(kit, handPoint(kit, s, 'l'), t > COOKIE[0] + 2.2);
      },
      cover: (kit, t, s) => nearer(kit, t, s.at, [oracleTrack]),
    }),
  ],
};
