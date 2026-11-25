import type { Look } from '@engine/figure/look';
import { SIT, STAND, WALK, planted } from '@engine/figure/poses';
import { fit, placedJoints, reach } from '@engine/figure/reach';
import {
  mirrorPose,
  pose,
  sampleClip,
  solve,
  type Pose,
  type PoseKey,
} from '@engine/figure/skeleton';
import { ellipsePoints, polyPath, type Pt } from '@engine/geom';
import type { Tones } from '@engine/ink/inks';
import type { V3 } from '@engine/iso/iso';
import { drawRoom } from '@engine/iso/room';
import { lightTones, steppedLight } from '@engine/light/rings';
import { actor, between, perform, type ActorState, type Beat } from '@engine/motion/timeline';
import type { SceneDef, SceneKit } from '@engine/types';
import { BROWN, JONES, NEO_OFFICE, SMITH } from '../figures/cast';
import { quadMap, rbox, sideQuad } from '../lib/props';
import { rabbitPoints } from '../lib/rabbit';

const W = 4.2;
const D = 3.8;
const H = 2.7;
const LOOP = 30;

/*
 * Set as in the film's wide shot from the corner camera: a bare green room, the door in the
 * side wall, and one long brushed-steel table standing askew, its right end swung about 27
 * degrees toward the room. Neo sits on its far side, right of centre, squared to the table;
 * Smith takes the chair on the near side, toward its left end.
 *
 * Everything at the table is placed in the table's own frame: u runs along it (+u toward its
 * right end), v across it (+v toward the near side).
 */
const TABLE = { cx: 2.2, cy: 1.85, z: 0.76, halfL: 0.95, halfW: 0.42 };
const SKEW = (27 * Math.PI) / 180;
const AU: readonly [number, number] = [Math.cos(SKEW), Math.sin(SKEW)];
const AV: readonly [number, number] = [-Math.sin(SKEW), Math.cos(SKEW)];
/** A point given in the table's frame, in room metres. */
const tw = (u: number, v: number, z = 0): V3 => [
  TABLE.cx + u * AU[0] + v * AV[0],
  TABLE.cy + u * AU[1] + v * AV[1],
  z,
];
/** Facing across the table toward the near side, and back toward the far side. */
const NEO_YAW = SKEW;
const SMITH_YAW = SKEW + Math.PI;
const NEO_SEAT = tw(0.4, -0.75);
const SMITH_SEAT = tw(-0.2, 0.75);
/** Neo's chair, pushed back as he is hauled up and slid in again as he is sat back down. */
const CHAIR_HOME = tw(0.4, -0.73);
const CHAIR_BACK = tw(0.4, -1.28);
const SMITH_CHAIR = tw(-0.2, 0.78);
/** The binder in front of Smith, in the table's frame: spine along v, cover opening across u. */
const FILE = { spine: -0.22, v0: 0.02, v1: 0.34, half: 0.2, thick: 0.035 };
/** The camera high on the side wall near the corner: the pivot at the end of its arm. */
const CCTV: V3 = [0.17, 0.42, 2.45];
/** Seconds for one sweep across the room and back, and the heading it sweeps about. */
const SWEEP = 10;
const CCTV_AIM = Math.atan2(TABLE.cy - CCTV[1], TABLE.cx - CCTV[0]);

const FLOOR: Tones = { green: 0.3, blue: 0.06, black: 0.07 };
const FLOOR_LIT: Tones = { green: 0.1 };
const WALL: Tones = { green: 0.26, blue: 0.08, black: 0.05 };
const WALL_SIDE: Tones = { green: 0.34, blue: 0.14, black: 0.08 };
const WALL_LIT: Tones = { green: 0.08 };
const STEEL: Tones = { blue: 0.14, green: 0.1, black: 0.1 };
const ALUMINIUM: Tones = { blue: 0.12, black: 0.1 };
const BINDER: Tones = { green: 0.85, black: 0.18 };
const BINDER_IN: Tones = { green: 0.45, black: 0.05 };

// ---- When things happen, in seconds.
const OPENS = [1.4, 2.2] as const;
const TURNS = [4.2, 4.9] as const;
const CLOSES = [26.6, 27.4] as const;
const FINGER = [8.3, 9.9] as const;
const SEALS = 11.3;
const UNSEALS = 25.2;
/** The agents cross to him, haul him up, walk him to the corner, pin him, bring him back. */
const FETCH = [11.7, 12.7] as const;
const RISE = [13.0, 13.6] as const;
const TURN_OUT = [13.6, 14.2] as const;
const OUT = [14.2, 16.6] as const;
const INTO_CORNER = [16.9, 17.4] as const;
const PINNED = [17.6, 20.4] as const;
const FROM_CORNER = [20.7, 21.2] as const;
const BACK = [21.4, 23.6] as const;
const SIT_DOWN = [23.6, 24.8] as const;
const LEAVE = [25.6, 26.8] as const;
/** The tube stutters as his mouth closes over, and now and then on its own. */
const FLICKERS = [3.1, 3.25, SEALS, SEALS + 0.15, SEALS + 0.4, 19.1, 22.5];

// ---- Faces: quiet, talking, the mouth sealed over; one hand a fist with the finger up.
const NEO_QUIET: Look = { ...NEO_OFFICE, face: { ...NEO_OFFICE.face, mouth: 'closed' } };
const NEO_TALK: Look = { ...NEO_OFFICE, face: { ...NEO_OFFICE.face, mouth: 'open' } };
const NEO_SEALED: Look = {
  ...NEO_OFFICE,
  face: { ...NEO_OFFICE.face, mouth: 'sealed', eyes: 'wide' },
};
/** The print mirrors room space, so the skeleton's left hand reads as his right. */
const NEO_FINGER: Look = { ...NEO_QUIET, hands: { l: 'finger' } };

type Side = 'l' | 'r';
const onTable = (base: Pose, side: Side, at: V3, yaw: number, target: V3, body: Look['body']) =>
  reach(base, side, target, {
    at,
    yaw,
    joint: 'palm',
    surface: TABLE.z,
    ...(body ? { body } : {}),
  });
const handsOnTable = (base: Pose, at: V3, yaw: number, l: V3, r: V3, body: Look['body']) =>
  onTable(onTable(base, 'l', at, yaw, l, body), 'r', at, yaw, r, body);
const gap = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const ARM = (s: Side): PoseKey[] => [`${s}Swing`, `${s}Out`, `${s}Twist`, `${s}Elbow`, `${s}Wrist`];

// ---- Neo, on the far side. Facing the table, his skeleton left is toward -u.
const NB = NEO_OFFICE.body;
const T = TABLE.z + 0.02;
/** Upright, forearms on the table. */
const NEO_SIT: Pose = handsOnTable(
  pose({ ...SIT, bend: 0.14 }),
  NEO_SEAT,
  NEO_YAW,
  tw(0.26, -0.23, T),
  tw(0.54, -0.23, T),
  NB,
);
/** Sitting back, hands drawn to the table's edge. */
const NEO_BACK: Pose = handsOnTable(
  pose({ ...SIT, bend: -0.04, nod: 0.05 }),
  NEO_SEAT,
  NEO_YAW,
  tw(0.2, -0.34, T),
  tw(0.6, -0.34, T),
  NB,
);
/** Leaning in to argue, one hand lifted off the table. */
const NEO_ARGUE: Pose = reach(
  onTable(pose({ ...SIT, bend: 0.32, nod: -0.12 }), 'l', NEO_SEAT, NEO_YAW, tw(0.24, -0.2, T), NB),
  'r',
  tw(0.6, -0.23, 1.1),
  { at: NEO_SEAT, yaw: NEO_YAW, ...(NB ? { body: NB } : {}) },
);
/**
 * The finger for Smith: elbow planted on the table, forearm straight up, back of the hand to
 * him; the other forearm flat on the table.
 */
const NEO_FLIP: Pose = (() => {
  const base = onTable(
    pose({ ...SIT, bend: 0.28, nod: -0.08, tilt: 0.12 }),
    'r',
    NEO_SEAT,
    NEO_YAW,
    tw(0.56, -0.24, T),
    NB,
  );
  const el = tw(0.25, -0.3, TABLE.z + 0.05);
  const wr = tw(0.28, -0.26, 1.05);
  const tip = tw(0.29, -0.25, 1.22);
  return fit(base, ARM('l'), (q) => {
    const J = placedJoints(q, NEO_SEAT, NEO_YAW, NB);
    return 1.2 * gap(J.lEl, el) + 1.5 * gap(J.lWr, wr) + 2 * gap(J.lTip, tip);
  });
})();
/** Both hands at his face, feeling for a mouth that is not there. */
const NEO_HANDS: Pose = pose({
  ...SIT,
  bend: 0.25,
  nod: -0.15,
  lSwing: 2.05,
  lOut: 0.25,
  lElbow: 2.35,
  rSwing: 2.0,
  rOut: 0.25,
  rElbow: 2.4,
});
/** On his feet between the agents, arms held a little out from his sides. */
const HELD: Pose = planted({
  ...STAND,
  bend: 0.06,
  nod: -0.05,
  lSwing: 0.15,
  lOut: 0.38,
  lElbow: 0.45,
  rSwing: 0.15,
  rOut: 0.38,
  rElbow: 0.45,
});
/** Fighting the hands on him: the head whips round, a knee comes up, the shoulders barely move. */
const thrash = (s: 1 | -1): Pose => ({
  ...HELD,
  twist: 0.07 * s,
  turn: 0.55 * s,
  tilt: 0.12 * s,
  nod: -0.15,
  ...(s > 0 ? { lHip: 0.55, lKnee: 0.75, lAnkle: 0.2 } : { rHip: 0.55, rKnee: 0.75, rAnkle: 0.2 }),
});

/** Neo's lines: the mouth flaps open and shut on a short beat. */
const talk = (from: number, to: number): Beat[] => {
  const out: Beat[] = [];
  for (let t = from, i = 0; t < to; t += 0.3, i++)
    out.push({ t, look: i % 2 ? NEO_QUIET : NEO_TALK });
  return out;
};

// ---- Smith, on the near side. Facing the table, his skeleton left is toward +u.
const SB = SMITH.body;
const FZ = TABLE.z + FILE.thick;
/** Hands resting on the shut binder. */
const SMITH_IDLE: Pose = handsOnTable(
  pose({ ...SIT, bend: 0.18, nod: 0.2 }),
  SMITH_SEAT,
  SMITH_YAW,
  tw(FILE.spine + 0.18, FILE.v1 - 0.02, FZ),
  tw(FILE.spine + 0.04, FILE.v1 - 0.02, FZ),
  SB,
);
/** Fingers under the cover's edge, ready to lift it. */
const SMITH_OPEN: Pose = onTable(
  SMITH_IDLE,
  'l',
  SMITH_SEAT,
  SMITH_YAW,
  tw(FILE.spine + FILE.half, FILE.v1 - 0.08, FZ),
  SB,
);
/** Bent over the open file, a hand either side of it. */
const SMITH_READ: Pose = handsOnTable(
  pose({ ...SIT, bend: 0.3, nod: 0.42 }),
  SMITH_SEAT,
  SMITH_YAW,
  tw(FILE.spine + FILE.half + 0.05, FILE.v1 - 0.05, T),
  tw(FILE.spine - FILE.half - 0.05, FILE.v1 - 0.05, T),
  SB,
);
/** Taking the corner of the top page to turn it. */
const SMITH_TURN: Pose = onTable(
  SMITH_READ,
  'l',
  SMITH_SEAT,
  SMITH_YAW,
  tw(FILE.spine + FILE.half - 0.02, FILE.v0 + 0.05, FZ),
  SB,
);
/** Sitting up from the file to look at Neo, hands flat on the table. */
const SMITH_LOOK: Pose = handsOnTable(
  pose({ ...SIT, bend: 0.1, nod: -0.05 }),
  SMITH_SEAT,
  SMITH_YAW,
  tw(FILE.spine + 0.12, FILE.v1 - 0.06, FZ),
  tw(-0.5, 0.3, T),
  SB,
);
/** Folding the cover back over. */
const SMITH_CLOSE: Pose = onTable(
  SMITH_READ,
  'r',
  SMITH_SEAT,
  SMITH_YAW,
  tw(FILE.spine - FILE.half, FILE.v1 - 0.08, FZ),
  SB,
);

// ---- Brown and Jones. Facing: yaw 0 looks along +y, PI/2 along -x, -PI/2 along +x.
const JONES_WALL: V3 = [0.62, 0.3, 0];
const BROWN_WALL: V3 = [3.75, 0.4, 0];
const facing = (a: V3, b: V3) => Math.atan2(-(b[0] - a[0]), b[1] - a[1]);
const along = (a: V3, dir: readonly [number, number], s: number): V3 => [
  a[0] + dir[0] * s,
  a[1] + dir[1] * s,
  0,
];
/** Where Neo stands once hauled up: a step back from where he sat, clear of the table's edge. */
const UP = tw(0.4, -0.85);
const PIN: V3 = [0.42, 0.42, 0];
/** The way to the corner, in single file: Jones ahead of him, Brown behind. */
const ROUTE = (() => {
  const dx = PIN[0] - UP[0];
  const dy = PIN[1] - UP[1];
  const len = Math.hypot(dx, dy);
  return { dir: [dx / len, dy / len] as const, len };
})();
const LEAD = 0.44;
/** Where they stop short of the corner before swinging him into it. */
const TURNING = along(UP, ROUTE.dir, ROUTE.len - 0.8);
const OUT_YAW = facing(UP, PIN);
const IN_YAW = facing(PIN, UP);
const PIN_YAW = -Math.PI / 4;
/** Agents' spots when pinning him: one on each side of the corner, pressing his shoulders. */
const JONES_PIN: V3 = [0.5, 0.95, 0];
const BROWN_PIN: V3 = [0.95, 0.5, 0];

/** Neo's shoulders and upper arms, and points behind the shoulders, for a pose placed in the room. */
function neoAt(p: Pose, at: V3, yaw: number) {
  const J = placedJoints(p, at, yaw, NB);
  const back = (sh: V3): V3 => [
    sh[0] + Math.sin(yaw) * 0.09,
    sh[1] - Math.cos(yaw) * 0.09,
    sh[2] + 0.02,
  ];
  return { lSh: J.lSh, rSh: J.rSh, lEl: J.lEl, rEl: J.rEl, lBack: back(J.lSh), rBack: back(J.rSh) };
}
/** Both hands on two points, each hand taking whichever point keeps the arms from crossing. */
function grip(
  look: Look,
  at: V3,
  yaw: number,
  a: V3,
  b: V3,
  base: Pose = { ...STAND, bend: 0.12 },
): Pose {
  const o = { at, yaw, ...(look.body ? { body: look.body } : {}) };
  const pairs = [
    ['l', a, 'r', b],
    ['r', a, 'l', b],
  ] as const;
  const tries = pairs.map(([s1, p1, s2, p2]) => {
    const q = reach(reach(base, s1, p1, o), s2, p2, o);
    const J = placedJoints(q, at, yaw, look.body);
    return { q, err: gap(J[`${s1}Tip`], p1) + gap(J[`${s2}Tip`], p2) };
  });
  return tries.sort((x, y) => x.err - y.err)[0]!.q;
}

const JONES_UP = along(UP, ROUTE.dir, LEAD);
const BROWN_UP = along(UP, ROUTE.dir, -LEAD);
// Hauled up from the table: each agent faces him from his side and takes an arm.
const UP_NEO = neoAt(HELD, UP, NEO_YAW);
const JONES_HAUL = grip(JONES, JONES_UP, facing(JONES_UP, UP), UP_NEO.lSh, UP_NEO.lEl);
const BROWN_HAUL = grip(BROWN, BROWN_UP, facing(BROWN_UP, UP), UP_NEO.rSh, UP_NEO.rEl);
// Out to the corner: Jones walks backward ahead of him, a hand on each shoulder; Brown
// shoves him from behind.
const OUT_NEO = neoAt(HELD, UP, OUT_YAW);
const JONES_PULL = grip(JONES, JONES_UP, facing(JONES_UP, UP), OUT_NEO.lSh, OUT_NEO.rSh);
const BROWN_PUSH = grip(BROWN, BROWN_UP, facing(BROWN_UP, UP), OUT_NEO.lBack, OUT_NEO.rBack);
// And back: Brown walks backward ahead of him, Jones shoves.
const IN_NEO = neoAt(HELD, UP, IN_YAW);
const BROWN_PULL = grip(BROWN, BROWN_UP, facing(BROWN_UP, UP), IN_NEO.lSh, IN_NEO.rSh);
const JONES_PUSH = grip(JONES, JONES_UP, facing(JONES_UP, UP), IN_NEO.lBack, IN_NEO.rBack);
// Pinned in the corner, a hand on his shoulder and one on his arm.
const PIN_NEO = neoAt(HELD, PIN, PIN_YAW);
const JONES_PIN_YAW = facing(JONES_PIN, PIN);
const BROWN_PIN_YAW = facing(BROWN_PIN, PIN);
const LEAN: Pose = { ...STAND, bend: 0.2 };
const JONES_PRESS = grip(JONES, JONES_PIN, JONES_PIN_YAW, PIN_NEO.lSh, PIN_NEO.lEl, LEAN);
const BROWN_PRESS = grip(BROWN, BROWN_PIN, BROWN_PIN_YAW, PIN_NEO.rSh, PIN_NEO.rEl, LEAN);
// Sat back down: hands on his shoulders, pressing down.
const SAT_NEO = neoAt(NEO_HANDS, NEO_SEAT, NEO_YAW);
const STOOP: Pose = { ...STAND, bend: 0.3 };
const JONES_HOLD_DOWN = grip(
  JONES,
  JONES_UP,
  facing(JONES_UP, UP),
  SAT_NEO.lSh,
  SAT_NEO.lBack,
  STOOP,
);
const BROWN_HOLD_DOWN = grip(
  BROWN,
  BROWN_UP,
  facing(BROWN_UP, UP),
  SAT_NEO.rSh,
  SAT_NEO.rBack,
  STOOP,
);

/** A hand up to the earpiece, listening. */
function earpiece(look: Look, at: V3, yaw: number): Pose {
  const { J, F } = solve(pose({ ...STAND, yaw }), look.body);
  const ear: V3 = [
    at[0] + J.head[0] + F.head[0]! * 0.1,
    at[1] + J.head[1] + F.head[3]! * 0.1,
    at[2] + J.head[2] - 0.02,
  ];
  return reach(STAND, 'r', ear, { at, yaw, ...(look.body ? { body: look.body } : {}) });
}
/** Shifting weight from one leg to the other while waiting. */
const SHIFT = mirrorPose(STAND);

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
/** A pose's arms and body over another's legs: walking while holding on. */
const onLegs = (upper: Pose, legs: Pose): Pose => {
  const out = { ...upper } as Record<PoseKey, number>;
  for (const k of LEGS) out[k] = legs[k];
  return out;
};
/**
 * Beats moving someone from `a` to `b` facing `yaw`, legs cycling (in reverse when they walk
 * away from where they face), body and arms held as in `upper`.
 */
function steps(
  a: V3,
  b: V3,
  t0: number,
  t1: number,
  yaw: number,
  upper?: Pose,
  backward = false,
): Beat[] {
  const out: Beat[] = [];
  for (let t = t0; t < t1 - 0.05; t += 0.25) {
    const u = (t - t0) / (t1 - t0);
    const legs = sampleClip(WALK, (backward ? -t : t) * 1.6);
    out.push({
      t,
      pose: upper ? onLegs(upper, legs) : legs,
      at: [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, 0],
      yaw,
      ease: 'linear',
    });
  }
  return out;
}

const NEO_BEATS: Beat[] = [
  { t: 0, pose: NEO_SIT, at: NEO_SEAT, yaw: NEO_YAW, look: NEO_QUIET },
  { t: 2.0, pose: { ...NEO_SIT, turn: -0.5 } },
  { t: 2.8, pose: NEO_SIT },
  { t: 3.8, pose: NEO_BACK },
  { t: 5.6, pose: NEO_BACK },
  { t: 6.0, pose: NEO_ARGUE },
  ...talk(6.0, 8.0),
  { t: FINGER[0], pose: NEO_FLIP, look: NEO_FINGER },
  { t: FINGER[1], pose: NEO_FLIP },
  { t: FINGER[1] + 0.3, pose: NEO_ARGUE, look: NEO_QUIET },
  ...talk(10.2, 11.0),
  { t: 11.1, look: NEO_QUIET },
  { t: SEALS, pose: NEO_ARGUE, look: NEO_SEALED },
  // Frozen a moment, so the sealed mouth reads before his hands go to it.
  { t: 11.8, pose: { ...NEO_SIT, nod: -0.12 } },
  { t: 12.3, pose: { ...NEO_SIT, nod: -0.12 } },
  { t: RISE[0], pose: NEO_HANDS },
  { t: RISE[1], pose: HELD, at: UP },
  { t: TURN_OUT[1], pose: HELD, yaw: OUT_YAW },
  ...steps(UP, TURNING, OUT[0], OUT[1], OUT_YAW, HELD),
  { t: OUT[1], pose: HELD, at: TURNING, yaw: OUT_YAW },
  // Spun round and run backward into the corner once Jones has stepped out of the way.
  { t: INTO_CORNER[0], pose: HELD, at: TURNING },
  { t: INTO_CORNER[1], pose: HELD, at: PIN, yaw: PIN_YAW },
  { t: PINNED[0], pose: thrash(1) },
  { t: 18.3, pose: thrash(-1) },
  { t: 18.9, pose: thrash(1) },
  { t: 19.5, pose: thrash(-1) },
  { t: PINNED[1], pose: HELD },
  // He leaves the corner once Brown has stepped out of his way.
  { t: FROM_CORNER[0], pose: HELD, at: PIN, yaw: PIN_YAW },
  { t: FROM_CORNER[1], pose: HELD, at: TURNING, yaw: IN_YAW },
  ...steps(TURNING, UP, BACK[0], BACK[1], IN_YAW, HELD),
  { t: BACK[1], pose: HELD, at: UP, yaw: IN_YAW },
  { t: SIT_DOWN[0] + 0.5, pose: HELD, yaw: NEO_YAW },
  { t: SIT_DOWN[1], pose: NEO_HANDS, at: NEO_SEAT },
  { t: UNSEALS, look: NEO_QUIET },
  { t: 25.8, pose: NEO_BACK },
  { t: 28.4, pose: NEO_BACK },
  { t: LOOP, pose: NEO_SIT },
];

/** An agent's whole part: waiting at the wall, then the fetch, the corner and back. */
function agentBeats(o: {
  wall: V3;
  wallYaw: number;
  idle: Beat[];
  /** +1 walks ahead of him on the way out, -1 behind. */
  side: 1 | -1;
  haul: Pose;
  out: Pose;
  back: Pose;
  pinAt: V3;
  pinYaw: number;
  into: readonly [number, number];
  from: readonly [number, number];
  press: Pose;
  hold: Pose;
}): Beat[] {
  const atUp = along(UP, ROUTE.dir, o.side * LEAD);
  const atTurn = along(TURNING, ROUTE.dir, o.side * LEAD);
  const inward = facing(atUp, UP);
  // The one ahead walks backward, facing him; the one behind walks forward, shoving.
  const leadsOut = o.side > 0;
  return [
    { t: 0, pose: STAND, at: o.wall, yaw: o.wallYaw },
    ...o.idle,
    { t: FETCH[0], pose: STAND, at: o.wall, yaw: facing(o.wall, atUp) },
    ...steps(o.wall, atUp, FETCH[0], FETCH[1], facing(o.wall, atUp)),
    { t: FETCH[1] + 0.2, pose: STAND, at: atUp, yaw: inward },
    { t: RISE[1], pose: o.haul },
    { t: TURN_OUT[1], pose: o.out },
    ...steps(atUp, atTurn, OUT[0], OUT[1], inward, o.out, leadsOut),
    { t: OUT[1], pose: o.out, at: atTurn },
    { t: o.into[0], pose: STAND, at: atTurn, yaw: facing(atTurn, o.pinAt) },
    ...steps(atTurn, o.pinAt, o.into[0], o.into[1], facing(atTurn, o.pinAt)),
    { t: o.into[1], pose: STAND, at: o.pinAt, yaw: o.pinYaw },
    { t: PINNED[0], pose: o.press },
    { t: 18.6, pose: { ...o.press, bend: o.press.bend + 0.08 } },
    { t: 19.4, pose: o.press },
    { t: PINNED[1], pose: o.press },
    { t: o.from[0], pose: STAND, at: o.pinAt, yaw: facing(o.pinAt, atTurn) },
    ...steps(o.pinAt, atTurn, o.from[0], o.from[1], facing(o.pinAt, atTurn)),
    { t: o.from[1], pose: STAND, at: atTurn, yaw: inward },
    { t: BACK[0], pose: o.back },
    ...steps(atTurn, atUp, BACK[0], BACK[1], inward, o.back, !leadsOut),
    { t: BACK[1], pose: o.back, at: atUp },
    { t: SIT_DOWN[0] + 0.5, pose: o.haul },
    { t: SIT_DOWN[1], pose: o.hold },
    { t: LEAVE[0], pose: o.hold },
    { t: LEAVE[0] + 0.2, pose: STAND, yaw: facing(atUp, o.wall) },
    ...steps(atUp, o.wall, LEAVE[0] + 0.2, LEAVE[1], facing(atUp, o.wall)),
    { t: LEAVE[1], pose: STAND, at: o.wall, yaw: facing(atUp, o.wall) },
    { t: LEAVE[1] + 0.5, pose: STAND, yaw: o.wallYaw },
    { t: LOOP, pose: STAND, yaw: o.wallYaw },
  ];
}

const JONES_BEATS = agentBeats({
  wall: JONES_WALL,
  wallYaw: -0.35,
  idle: [
    { t: 2.5, pose: SHIFT },
    { t: 5.0, pose: earpiece(JONES, JONES_WALL, -0.35) },
    { t: 6.6, pose: earpiece(JONES, JONES_WALL, -0.35) },
    { t: 7.4, pose: STAND },
    { t: 9.0, pose: { ...STAND, turn: -0.4 } },
    { t: 10.4, pose: SHIFT },
  ],
  side: 1,
  haul: JONES_HAUL,
  out: JONES_PULL,
  back: JONES_PUSH,
  pinAt: JONES_PIN,
  pinYaw: JONES_PIN_YAW,
  // Ahead of him going in, so out of his way first; last to leave the corner.
  into: [16.6, 17.1],
  from: [20.9, 21.4],
  press: JONES_PRESS,
  hold: JONES_HOLD_DOWN,
});
const BROWN_BEATS = agentBeats({
  wall: BROWN_WALL,
  wallYaw: 0.35,
  idle: [
    { t: 3.6, pose: { ...SHIFT, turn: 0.7, nod: -0.2 } },
    { t: 5.2, pose: { ...SHIFT, turn: 0.7, nod: -0.2 } },
    { t: 6.0, pose: STAND },
    { t: 8.8, pose: { ...STAND, turn: 0.3 } },
    { t: 10.0, pose: SHIFT },
  ],
  side: -1,
  haul: BROWN_HAUL,
  out: BROWN_PUSH,
  back: BROWN_PULL,
  pinAt: BROWN_PIN,
  pinYaw: BROWN_PIN_YAW,
  // Behind him going in, so follows him; first out of the corner, ahead of him coming back.
  into: [17.0, 17.6],
  from: [20.4, 20.9],
  press: BROWN_PRESS,
  hold: BROWN_HOLD_DOWN,
});
const jonesTrack = perform(JONES, JONES_BEATS, LOOP);
const brownTrack = perform(BROWN, BROWN_BEATS, LOOP);

/**
 * A brushed-aluminium chair turned to `yaw` (the way its sitter faces): seat at 0.45 m.
 * `part` prints the seat and legs, the back, or both.
 */
function chair(kit: SceneKit, at: V3, yaw: number, part: 'seat' | 'back' | 'all' = 'all'): void {
  const fwd: [number, number] = [-Math.sin(yaw), Math.cos(yaw)];
  const right: [number, number] = [Math.cos(yaw), Math.sin(yaw)];
  const p = (u: number, v: number): [number, number] => [
    at[0] + right[0] * u + fwd[0] * v,
    at[1] + right[1] * u + fwd[1] * v,
  ];
  const dark = { ...ALUMINIUM, black: 0.25 };
  if (part !== 'back') {
    const legs = [p(-0.19, -0.19), p(0.19, -0.19), p(-0.19, 0.19), p(0.19, 0.19)].sort(
      (a, b) => a[0] + a[1] - (b[0] + b[1]),
    );
    for (const [x, y] of legs) rbox(kit, x, y, 0, 0.022, 0.022, 0.42, yaw, dark, { outline: 0.4 });
    rbox(kit, ...p(0, 0), 0.42, 0.42, 0.42, 0.03, yaw, ALUMINIUM, { outline: 0.6 });
  }
  if (part !== 'seat') {
    for (const u of [-0.19, 0.19])
      rbox(kit, ...p(u, -0.205), 0.45, 0.022, 0.022, 0.4, yaw, dark, { outline: 0.4 });
    rbox(kit, ...p(0, -0.205), 0.6, 0.42, 0.025, 0.26, yaw, ALUMINIUM, { outline: 0.6 });
  }
}

/** Neo's chair: under him, pushed back while he is up, slid in again as he sits. */
const chairAt = (t: number): V3 => {
  const u = between(t, ...RISE) * (1 - between(t, SIT_DOWN[0] + 0.5, SIT_DOWN[1]));
  return [
    CHAIR_HOME[0] + (CHAIR_BACK[0] - CHAIR_HOME[0]) * u,
    CHAIR_HOME[1] + (CHAIR_BACK[1] - CHAIR_HOME[1]) * u,
    0,
  ];
};
const neoChair = (kit: SceneKit, t: number) => chair(kit, chairAt(t), NEO_YAW);

/** Footprint depth toward the viewer. */
const depth = (p: readonly number[]) => p[0]! + p[1]!;
/** Reprints whoever and whatever stands nearer than `at`, for the cover of the figure there. */
function nearer(
  kit: SceneKit,
  t: number,
  at: V3,
  others: ((t: number) => ActorState)[],
  withChair: boolean,
): void {
  if (withChair && depth(chairAt(t)) > depth(at) + 0.2) neoChair(kit, t);
  for (const track of others) {
    const s = track(t);
    if (depth(s.at) > depth(at) + 0.1) kit.figure(s.at, s.pose, s.look, s.yaw);
  }
}

/** The tabletop's surface as a unit map: a along the table from its left end, b from its far edge. */
function topMap(kit: SceneKit): (a: number, b: number) => Pt {
  const { halfL: l, halfW: w, z } = TABLE;
  return quadMap([
    kit.iso.pv(tw(-l, w, z)),
    kit.iso.pv(tw(l, w, z)),
    kit.iso.pv(tw(l, -w, z)),
    kit.iso.pv(tw(-l, -w, z)),
  ]);
}

/** The scratched steel table standing askew, the rabbit among the scratches, Smith's binder on it. */
function table(kit: SceneKit, t: number): void {
  const { print } = kit;
  const r = kit.fixed;
  const { halfL: l, halfW: w, z } = TABLE;
  const legs = [
    tw(-l + 0.06, -w + 0.06),
    tw(l - 0.06, -w + 0.06),
    tw(-l + 0.06, w - 0.06),
    tw(l - 0.06, w - 0.06),
  ].sort((a, b) => depth(a) - depth(b));
  for (const [x, y] of legs)
    rbox(kit, x, y, 0, 0.05, 0.05, z - 0.04, SKEW, { blue: 0.2, black: 0.25 }, { outline: 0.6 });
  rbox(
    kit,
    TABLE.cx,
    TABLE.cy,
    z - 0.04,
    l * 2,
    w * 2,
    0.04,
    SKEW,
    { blue: 0.2, green: 0.13, black: 0.14 },
    { outline: 0.9 },
  );
  const top = topMap(kit);
  // Brushed steel catches the tube in streaks along its length.
  for (let i = 0; i < 12; i++) {
    const a = 0.1 + r() * 0.6;
    const b = 0.08 + r() * 0.84;
    kit.line([top(a, b), top(a + 0.15 + r() * 0.15, b + 0.01)], 0.5, {
      amp: 0.02,
      taper: 0.6,
      ink: 'green',
    });
    print.erase(polyPath(strokeBox(top(a, b + 0.03), top(a + 0.2, b + 0.035))));
  }
  const gouge = (pts: Pt[]) => kit.line(pts, 0.22, { amp: 0.03, taper: 0.4, ink: 'blue' });
  for (let i = 0; i < 9; i++) {
    const a = 0.3 + r() * 0.6;
    const b = 0.1 + r() * 0.8;
    const n = 2 + Math.floor(r() * 3);
    const pts: Pt[] = [];
    for (let k = 0; k < n; k++) pts.push(top(a + (r() - 0.5) * 0.06, b + (r() - 0.5) * 0.12));
    gouge(pts);
  }
  // Someone counted days here.
  for (let k = 0; k < 5; k++) gouge([top(0.86, 0.18 + k * 0.025), top(0.92, 0.18 + k * 0.025)]);
  gouge([top(0.87, 0.17), top(0.91, 0.3)]);
  // The rabbit, scratched in front of Neo: only readable close up.
  const bunny = rabbitPoints(0, 0, 1, true).map(([a, b]) => top(0.66 + a * 0.06, 0.18 + b * 0.12));
  kit.line([...bunny, bunny[0]!], 0.18, { amp: 0.01, taper: 0, ink: 'blue' });

  binder(kit, t);
}

/** A thin parallelogram between two screen points, for a streak of light. */
function strokeBox(a: Pt, b: Pt): Pt[] {
  return [a, [a[0] + 0.6, a[1]], [b[0] + 0.6, b[1]], b];
}

/**
 * Smith's thick green binder: shut, then the cover swings over to the left of the spine, a
 * page turns, and at the end it shuts again.
 */
function binder(kit: SceneKit, t: number): void {
  const { iso } = kit;
  const { spine, v0, v1, half, thick } = FILE;
  const z0 = TABLE.z + 0.002;
  const z1 = z0 + thick;
  const p = (u: number, v: number, z: number) => iso.pv(tw(u, v, z));
  const open = between(t, ...OPENS) * (1 - between(t, ...CLOSES));
  const turn = between(t, ...TURNS) * (1 - between(t, ...CLOSES));
  const flat = (u0: number, u1: number, z: number, tones: Tones) =>
    kit.face([p(u0, v1, z), p(u1, v1, z), p(u1, v0, z), p(u0, v0, z)], tones, { outline: 0.35 });
  const typed = (u0: number, u1: number, z: number, photo: boolean) => {
    flat(u0, u1, z, {});
    // Read from Smith's side: lines run across u, the top of the page is the far edge.
    const m = quadMap([p(u1, v0, z), p(u0, v0, z), p(u0, v1, z), p(u1, v1, z)]);
    for (let l = 0; l < 8; l++)
      kit.line([m(0.12, 0.15 + l * 0.09), m(0.5 + ((l * 37) % 35) / 100, 0.15 + l * 0.09)], 0.15, {
        amp: 0.01,
      });
    if (photo)
      kit.face(
        [m(0.6, 0.08), m(0.9, 0.08), m(0.9, 0.35), m(0.6, 0.35)],
        { black: 0.55, green: 0.2 },
        { outline: 0.25 },
      );
  };
  // The block of pages on the right of the spine.
  const [bx, by] = tw(spine + half / 2, (v0 + v1) / 2);
  rbox(
    kit,
    bx,
    by,
    z0,
    half - 0.015,
    v1 - v0 - 0.02,
    thick - 0.004,
    SKEW,
    { black: 0.06 },
    { outline: 0.35 },
  );
  if (open > 0.5) {
    flat(spine - half, spine, z0, BINDER_IN);
    if (turn >= 1) typed(spine - half + 0.012, spine - 0.006, z0 + 0.002, false);
    typed(spine + 0.008, spine + half - 0.012, z1 - 0.002, turn < 1);
  }
  // A leaf swinging over the spine: the cover, or a page.
  const leaf = (a: number, tones: Tones, lines: boolean) => {
    const u = spine + Math.cos(a) * half;
    const z = z1 + Math.sin(a) * half;
    const q = [p(spine, v0, z1), p(u, v0, z), p(u, v1, z), p(spine, v1, z1)];
    kit.face(q, tones, { outline: 0.35 });
    if (lines) {
      const m = quadMap(q);
      for (let l = 0; l < 5; l++)
        kit.line([m(0.2 + l * 0.12, 0.15), m(0.2 + l * 0.12, 0.85)], 0.14, { amp: 0.01 });
    }
  };
  if (turn > 0 && turn < 1) leaf(turn * Math.PI, {}, true);
  if (open < 1) leaf(open * Math.PI, open < 0.5 ? BINDER : BINDER_IN, false);
  kit.line([p(spine, v0, z1 + 0.004), p(spine, v1, z1 + 0.004)], 0.9, {
    amp: 0,
    taper: 0,
    ink: 'green',
  });
}

/**
 * The fluorescent fixture high on the back wall above the table, its tube lit or, for a
 * moment, dead. Mounted on the wall, it sits above everyone who stands in front of it.
 */
function fixture(kit: SceneKit, lit: boolean): void {
  const { iso } = kit;
  const z = 2.36;
  const cx = TABLE.cx;
  kit.box(cx - 0.7, 0, z, cx + 0.7, 0.12, z + 0.09, {
    top: STEEL,
    left: { blue: 0.1 },
    right: { blue: 0.18, black: 0.1 },
  });
  kit.face(
    iso.wallX(0.121, cx - 0.64, cx + 0.64, z + 0.015, z + 0.075),
    lit ? {} : { green: 0.4, blue: 0.25, black: 0.2 },
    { outline: 0.3 },
  );
}

const flickering = (t: number) => FLICKERS.some((f) => t >= f && t < f + 0.1);

/**
 * The interrogation room: pale green tiles, a fluorescent tube, one long steel table standing
 * askew and a camera in the corner sweeping it. Smith opens Neo's file and reads it to him;
 * Neo argues, gives him the finger, and his mouth seals over. Brown and Jones haul him up,
 * walk him into the corner and pin him there, then sit him back down. The rabbit is one more
 * scratch in the tabletop.
 */
export const interrogation: SceneDef = {
  id: 'interrogation',
  room: { w: W, d: D, h: H },
  k: 60,
  seed: 1205,
  loop: LOOP,
  poster: 18.4,
  draw(kit) {
    const { iso, print } = kit;
    const paths = drawRoom(kit, {
      floor: FLOOR,
      backWall: WALL,
      sideWall: WALL_SIDE,
      slabFront: { green: 0.45, blue: 0.3, black: 0.3 },
      slabSide: { green: 0.45, blue: 0.4, black: 0.45 },
    });

    // Light from the tube: stepped pools, brightest under the table, fading to the walls.
    const pool = iso.p(TABLE.cx, TABLE.cy, 0);
    steppedLight(
      print,
      4,
      (i) => ellipsePoints(pool[0], pool[1], 170 - i * 34, 90 - i * 18, 48),
      (i, n) => lightTones(FLOOR, FLOOR_LIT, (i + 1) / n),
      { knockout: true, clip: paths.floor, seed: kit.seed() },
    );
    const backC = iso.p(TABLE.cx, 0, 2.2);
    steppedLight(
      print,
      3,
      (i) => ellipsePoints(backC[0], backC[1], 120 - i * 30, 70 - i * 18, 40),
      (i, n) => lightTones(WALL, WALL_LIT, (i + 1) / n),
      { knockout: true, clip: paths.backWall!, seed: kit.seed() },
    );
    const sideC = iso.p(0, TABLE.cy, 2.3);
    steppedLight(
      print,
      3,
      (i) => ellipsePoints(sideC[0], sideC[1], 100 - i * 26, 64 - i * 16, 40),
      (i, n) => lightTones(WALL_SIDE, WALL_LIT, (i + 1) / n),
      { knockout: true, clip: paths.sideWall!, seed: kit.seed() },
    );

    // Square wall panels above a coved skirting, as in the set; square floor tiles.
    kit.line([iso.p(0, 0, 0.12), iso.p(W, 0, 0.12)], 0.35, { amp: 0.1 });
    kit.line([iso.p(0, 0, 0.12), iso.p(0, D, 0.12)], 0.35, { amp: 0.1 });
    tiles(kit, 0.12, 0.12);
    floorTiles(kit);

    // A steel door in the side wall with a wired-glass slot.
    const door = sideQuad(kit, '+x', 0.004, 2.55, 3.45, 0, 2.1);
    kit.face(door, { green: 0.2, blue: 0.2, black: 0.18 });
    const dm = quadMap(door);
    kit.face(
      [dm(0.3, 0.35), dm(0.7, 0.35), dm(0.7, 0.15), dm(0.3, 0.15)],
      { green: 0.5, blue: 0.4, black: 0.45 },
      { outline: 0.4 },
    );
    for (let i = 1; i < 4; i++)
      kit.line([dm(0.3 + i * 0.1, 0.15), dm(0.3 + i * 0.1, 0.35)], 0.15, { amp: 0 });
    const [hx, hy] = dm(0.85, 0.52);
    print.fill(polyPath(ellipsePoints(hx, hy, 1, 0.7, 10)), { black: 0.7 });
  },
  motion: [
    // The tube stutters: for a frame or two the light goes out of the walls and the floor. The
    // side wall is printed again only above the door, which the layer must not cover.
    {
      fps: 12,
      draw(kit, t) {
        if (!flickering(t)) return;
        kit.face(kit.iso.wallX(0.001, 0, W, 1.2, H), WALL, { outline: 0 });
        kit.face(kit.iso.wallY(0.001, 0, D, 2.15, H), WALL_SIDE, { outline: 0 });
        tiles(kit, 1.2, 2.15);
        kit.face(kit.iso.floor(0, 0, W, D), FLOOR, { outline: 0 });
        floorTiles(kit);
      },
    },
    // The camera sweeping the room on its arm, its lamp blinking.
    {
      fps: 8,
      period: SWEEP,
      draw(kit, t) {
        const { iso, print } = kit;
        const [px, py, pz] = CCTV;
        // The plate on the wall and the arm out to the pivot.
        kit.box(
          0,
          py - 0.07,
          pz - 0.07,
          0.02,
          py + 0.07,
          pz + 0.07,
          { black: 0.55 },
          { outline: 0.4 },
        );
        kit.box(
          0.02,
          py - 0.02,
          pz - 0.02,
          px,
          py + 0.02,
          pz + 0.02,
          { black: 0.7 },
          { outline: 0.3 },
        );
        kit.box(
          px - 0.02,
          py - 0.02,
          pz - 0.08,
          px + 0.02,
          py + 0.02,
          pz,
          { black: 0.7 },
          { outline: 0.3 },
        );
        const a = CCTV_AIM + 0.55 * Math.sin((t / SWEEP) * Math.PI * 2);
        const out = (s: number): [number, number] => [px + Math.cos(a) * s, py + Math.sin(a) * s];
        const z0 = pz - 0.2;
        // The housing, tipped down a little toward the table, with a hood over the lens.
        rbox(
          kit,
          ...out(0.07),
          z0,
          0.32,
          0.13,
          0.12,
          a,
          { black: 0.12, blue: 0.1 },
          { outline: 0.55 },
        );
        rbox(kit, ...out(0.18), z0 + 0.12, 0.14, 0.16, 0.012, a, { black: 0.35 }, { outline: 0.4 });
        const lens = iso.pv([...out(0.235), z0 + 0.055]);
        const u = iso.k / 60;
        kit.face(
          ellipsePoints(lens[0], lens[1], 2.2 * u, 2 * u, 14),
          { black: 1 },
          { outline: 0.3 },
        );
        print.erase(
          polyPath(ellipsePoints(lens[0] - 0.6 * u, lens[1] - 0.6 * u, 0.5 * u, 0.4 * u, 6)),
        );
        if (Math.floor(t * 2) % 2 === 0) {
          const led = iso.pv([...out(-0.06), z0 + 0.125]);
          print.erase(polyPath(ellipsePoints(led[0], led[1], 1.4 * u, 1.1 * u, 8)));
          print.fill(polyPath(ellipsePoints(led[0], led[1], 0.9 * u, 0.7 * u, 8)), { red: 1 });
        }
      },
    },
    // The tube on the back wall, behind everyone.
    { fps: 12, draw: (kit, t) => fixture(kit, !flickering(t)) },
    // Neo's chair, under the people who walk behind it; their covers print it again where it
    // stands in front of them.
    { fps: 12, draw: (kit, t) => neoChair(kit, t) },
    // Jones: at the wall, then fetching him, out to the corner and back.
    actor(JONES, JONES_BEATS, { cover: (kit, t, s) => nearer(kit, t, s.at, [], true) }),
    // Brown: the same from the other side.
    actor(BROWN, BROWN_BEATS, { cover: (kit, t, s) => nearer(kit, t, s.at, [jonesTrack], true) }),
    // Neo: argues, gives Smith the finger, his mouth seals over, he is walked to the corner,
    // pinned, and sat back down. The table stands between his legs and the rest of him.
    actor(NEO_QUIET, NEO_BEATS, {
      between: (kit, t) => table(kit, t),
      cover: (kit, t, s, legs) => {
        nearer(kit, t, s.at, [jonesTrack, brownTrack], true);
        // Whoever was printed again over his legs still stands behind the table.
        kit.print.clip(legs, () => table(kit, t));
      },
    }),
    // Smith: opens the binder, reads, turns a page, looks up at him; watches him dragged to the
    // corner and back; shuts the binder. His knees go under the table's near edge.
    actor(
      SMITH,
      [
        { t: 0, pose: SMITH_IDLE, at: SMITH_SEAT, yaw: SMITH_YAW },
        { t: 0.8, pose: SMITH_IDLE },
        { t: OPENS[0], pose: SMITH_OPEN },
        { t: OPENS[1] + 0.2, pose: SMITH_READ },
        { t: 3.4, pose: { ...SMITH_READ, nod: SMITH_READ.nod + 0.1 } },
        { t: TURNS[0], pose: SMITH_TURN },
        { t: TURNS[1] + 0.2, pose: SMITH_READ },
        { t: 5.6, pose: SMITH_LOOK },
        { t: FINGER[0] + 0.4, pose: { ...SMITH_LOOK, tilt: 0.15 } },
        { t: FINGER[1], pose: { ...SMITH_LOOK, tilt: 0.15 } },
        { t: SEALS, pose: { ...SMITH_LOOK, nod: -0.12 } },
        { t: OUT[0], pose: SMITH_LOOK },
        { t: INTO_CORNER[0], pose: { ...SMITH_LOOK, turn: -0.5 } },
        { t: PINNED[1], pose: { ...SMITH_LOOK, turn: -0.5 } },
        { t: BACK[1], pose: SMITH_LOOK },
        { t: 25.8, pose: SMITH_READ },
        { t: CLOSES[0], pose: SMITH_CLOSE },
        { t: CLOSES[1] + 0.3, pose: SMITH_IDLE },
        { t: LOOP, pose: SMITH_IDLE },
      ],
      {
        before: (kit) => chair(kit, SMITH_CHAIR, SMITH_YAW, 'seat'),
        between: (kit, t) => {
          // The table again over his knees: only its near half and near side, where nothing
          // of Neo's ever rests.
          const { halfL: l, halfW: w, z } = TABLE;
          const p = (u: number, v: number, h: number) => kit.iso.pv(tw(u, v, h));
          const near = polyPath([
            p(-l, 0, z),
            p(l, 0, z),
            p(l, w, z),
            p(l, w, 0),
            p(-l, w, 0),
            p(-l, w, z),
          ]);
          kit.print.clip(near, () => table(kit, t));
        },
        after: (kit) => chair(kit, SMITH_CHAIR, SMITH_YAW, 'back'),
      },
    ),
  ],
};

/** The square wall panels, from `back` and `side` metres up the back and side walls to the ceiling. */
function tiles(kit: SceneKit, back: number, side: number): void {
  const { iso } = kit;
  const tile = 0.45;
  for (let x = tile; x < W; x += tile)
    kit.line([iso.p(x, 0, back), iso.p(x, 0, H)], 0.16, { amp: 0.1, taper: 0 });
  for (let y = tile; y < D; y += tile)
    kit.line([iso.p(0, y, side), iso.p(0, y, H)], 0.16, { amp: 0.1, taper: 0 });
  for (let z = 0.12 + tile; z < H; z += tile) {
    if (z > back) kit.line([iso.p(0, 0, z), iso.p(W, 0, z)], 0.16, { amp: 0.1, taper: 0 });
    if (z > side) kit.line([iso.p(0, 0, z), iso.p(0, D, z)], 0.16, { amp: 0.1, taper: 0 });
  }
}

/** Square floor tiles. */
function floorTiles(kit: SceneKit): void {
  const { iso } = kit;
  for (let x = 0.6; x < W; x += 0.6)
    kit.line([iso.p(x, 0, 0), iso.p(x, D, 0)], 0.18, { amp: 0.1, taper: 0 });
  for (let y = 0.6; y < D; y += 0.6)
    kit.line([iso.p(0, y, 0), iso.p(W, y, 0)], 0.18, { amp: 0.1, taper: 0 });
}
