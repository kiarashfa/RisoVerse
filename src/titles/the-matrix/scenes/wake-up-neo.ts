import type { Look } from '@engine/figure/look';
import { SIT, STAND, WALK } from '@engine/figure/poses';
import { fit, reach } from '@engine/figure/reach';
import {
  add,
  apply,
  dot3,
  mix3,
  norm3,
  pose,
  sampleClip,
  solve,
  type M3,
  type Pose,
  type PoseKey,
} from '@engine/figure/skeleton';
import { ellipsePoints, polyPath, type Pt } from '@engine/geom';
import type { Tones } from '@engine/ink/inks';
import type { V3 } from '@engine/iso/iso';
import { lightTones, steppedLight } from '@engine/light/rings';
import { actor, between, placed, type Beat } from '@engine/motion/timeline';
import type { MotionDef, SceneDef, SceneKit } from '@engine/types';
import { CHOI, DUJOUR, NEO_ASLEEP, NEO_FLAT } from '../figures/cast';
import { printGlyph } from '../lib/glyphs';
import {
  cable,
  crt,
  deskPhone,
  gearBox,
  keyboard,
  magazines,
  mug,
  officeChair,
  officeChairBack,
  openBox,
  papers,
  planks,
  quadMap,
  rbox,
  sideQuad,
  turned,
  type Crt,
} from '../lib/props';
import { whiteRabbit } from '../lib/rabbit';

const W = 4.6;
const D = 3.3;
const H = 2.55;
const DESK_Z = 0.74;
const LOOP = 24;

const WALL: Tones = { green: 0.5, blue: 0.38, black: 0.3 };
const WALL_SIDE: Tones = { green: 0.55, blue: 0.48, black: 0.38 };
const GLOW: Tones = { green: 0.3, blue: 0.04 };
const FLOOR: Tones = { green: 0.42, red: 0.16, black: 0.24 };
const DESK: Tones = { green: 0.3, red: 0.08, black: 0.2 };
const OAK: Tones = { red: 0.38, green: 0.42, black: 0.14 };
const BEIGE: Tones = { red: 0.16, green: 0.22, black: 0.1 };
const PALE_GREY: Tones = { black: 0.1, blue: 0.05 };
const SCREEN: Tones = { green: 0.55, black: 0.7, blue: 0.3 };

/*
 * The desk, from the overhead shots of the film. Neo sits facing the back wall. On the
 * print his right is toward +x and his left toward -x (see RIGHT_ARM). Straight ahead of
 * him, to the left: the monitor, and in front of it the split keyboard, its right end
 * where his head lies. To his right: the mouse pad just past his head, a CD, a floppy and
 * sticky notes up by the monitor's side, then the open printer and the stereo. The run to
 * his left is heaped with drives, boards and cables, and turns down the side wall.
 */
/** How far the back desk reaches into the room. */
const DESK_EDGE = 0.95;
const BACK_DESK = { x0: 0, x1: 2.7, y0: 0, y1: DESK_EDGE };
const SIDE_DESK = { x0: 0, x1: 0.75, y0: DESK_EDGE, y1: 2.3 };
const RIGHT_DESK = { x0: 2.3, x1: 2.7, y0: DESK_EDGE, y1: 1.55 };

/** Where Neo's chair stands, and where his head lies on the desk, one cheek down. */
const SEAT: V3 = [1.5, 1.28, 0];
const HEAD: V3 = [1.56, 0.68, DESK_Z + 0.1];
const MONITOR = [1.38, 0.21, DESK_Z] as const;
/** The split keyboard lies along the desk to the left of his head. */
const KEYS = { x0: 0.95, x1: 1.44, y0: 0.5, y1: 0.7 };
const CD: V3 = [1.8, 0.38, DESK_Z];
const MOUSE_PAD = { x0: 1.72, x1: 1.94, y0: 0.62, y1: 0.82 };
const PRINTER = { x0: 1.94, x1: 2.32, y0: 0.12, y1: 0.48, h: 0.13 };
const DECK = { x0: 2.36, x1: 2.68, y0: 0.08, y1: 0.42, h: 0.1 };
const JACK: V3 = [DECK.x0 + 0.04, DECK.y1, DESK_Z + 0.04];
const HEADPHONES_ON_DESK: V3 = [1.72, 0.66, DESK_Z];
const ROUTER = [0.08, 1.0] as const;
const DOOR = { y0: 2.5, y1: 3.15, h: 2.0 };
const KNOCKS = [9.0, 9.3, 9.6];
/** The door swings open as the guests arrive and shuts behind them as they leave. */
const DOOR_OPENS = [11.2, 12.0] as const;
const DOOR_SHUTS = [19.4, 20.2] as const;
/** The hollowed book on the side desk. */
const BOOK = { x0: 0.2, x1: 0.54, y0: 1.24, y1: 1.49 };
const WAKES = 10.8;
const SLEEPS_AGAIN = 21.3;
/** The blinds' window over the bed, and how long the street light takes to cross it. */
const BLINDS = { x0: 3.35, x1: 4.35, z0: 1.15, z1: 2.15 };
const SWEEP = 5;

/** The four lines the screen types, by glyph count, and when each starts. */
const LINES = [
  { at: 2.5, n: 13, seed: 900 },
  { at: 4.2, n: 18, seed: 940 },
  { at: 6.0, n: 22, seed: 980 },
  { at: 7.8, n: 16, seed: 1020 },
] as const;
const TYPE_RATE = 9;

/** Monitor geometry shared by the static set and the screen layer. */
function monitor(kit: SceneKit): Crt {
  return crt(kit, MONITOR, '+y', 0.4, { body: BEIGE, glass: SCREEN });
}

const NEO_YAW = Math.PI;

type Side = 'l' | 'r';
/**
 * The dimetric view is a mirror image of room space (x runs down and right, y down and
 * left), so the skeleton's left arm is the one that reads as his right on the print.
 */
const RIGHT_ARM: Side = 'l';
const LEFT_ARM: Side = 'r';

// ---- The slump, fitted to the desk. Poses are seated at the desk, facing it (-y).

const gap = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** 0 when a bone axis points along `want`, up to 2 when it points the other way. */
const off = (F: M3, axis: V3, want: V3) => 1 - dot3(norm3(apply(F, axis)), norm3(want));
const seated = (q: Pose) => {
  const { J, F } = solve(pose({ ...q, yaw: q.yaw + NEO_YAW }), NEO_ASLEEP.body);
  for (const k of Object.keys(J) as (keyof typeof J)[]) J[k] = add(J[k], SEAT);
  return { J, F };
};
const overDesk = (p: V3) => p[1] < DESK_EDGE + 0.03;
/** How far a joint over the desk has sunk below `lift` above the top, or floats above `lift + slack`. */
const onDesk = (p: V3, lift: number, slack = 0.03) =>
  overDesk(p)
    ? Math.max(0, DESK_Z + lift - p[2]) * 12 + Math.max(0, p[2] - DESK_Z - lift - slack) * 4
    : 0;

/**
 * Asleep across the desk: the back rounded over its edge, the head laid on its right cheek
 * with the face toward the keyboard and the top of the head toward the monitor.
 */
const SLUMPED: Pose = fit(
  pose({ ...SIT, bend: 1.2, nod: 0.5, turn: 1.2 }),
  ['bend', 'side', 'twist', 'nod', 'turn', 'tilt'],
  (q) => {
    const { J, F } = seated(q);
    let c = 4 * gap(J.head, HEAD);
    // The crown points to the monitor; the face looks along the desk toward the keyboard.
    c += off(F.head, [0, 0, 1], [0.1, -1, 0.05]) + off(F.head, [0, 1, 0], [-1, 0, -0.15]);
    // The chest rests on the desk edge rather than sinking into it.
    c += onDesk(J.neck, 0.09, 0.06) + onDesk(J.chest, 0.08, 1);
    return c + 0.15 * (Math.abs(q.side) + Math.abs(q.twist) + Math.abs(q.tilt));
  },
  { bend: [0, 1.7], nod: [-0.4, 1.3], turn: [-1.8, 1.8], tilt: [-1, 1] },
);

const ARM_KEYS = (s: Side): PoseKey[] => [
  `${s}Swing`,
  `${s}Out`,
  `${s}Twist`,
  `${s}Elbow`,
  `${s}Wrist`,
];
/** Lays one arm on the desk through the given elbow, wrist and fingertip marks. */
function layArm(base: Pose, side: Side, marks: { el?: V3; wr?: V3; tip: V3 }): Pose {
  const cost = (surface: boolean) => (q: Pose) => {
    const { J, F } = seated(q);
    const el = J[`${side}El`];
    const wr = J[`${side}Wr`];
    const tip = J[`${side}Tip`];
    let c = 2 * gap(tip, marks.tip);
    if (marks.wr) c += 1.5 * gap(wr, marks.wr);
    if (marks.el) c += gap(el, marks.el);
    if (surface) c += onDesk(el, 0.04) + onDesk(wr, 0.03) + onDesk(tip, 0.015);
    // The palm lies flat: the hand's thickness stands upright.
    return c + 0.3 * (1 - Math.abs(dot3(norm3(apply(F[`${side}Hand`], [0, 1, 0])), [0, 0, 1])));
  };
  // Reach the marks first, then settle onto the desk: a hanging arm cannot pass up through
  // the desktop while the surface pushes back.
  return fit(fit(base, ARM_KEYS(side), cost(false)), ARM_KEYS(side), cost(true));
}

/**
 * His right arm lies out along the desk with the hand at the monitor's right side by the
 * CD; his left lies folded along the front of the keyboard, the hand up by his face.
 */
const RIGHT_ARM_MARKS = {
  el: [1.72, 0.66, DESK_Z + 0.045],
  wr: [1.69, 0.42, DESK_Z + 0.035],
  tip: [1.665, 0.27, DESK_Z + 0.02],
} as const;
const LEFT_ARM_MARKS = {
  el: [1.08, KEYS.y1 + 0.08, DESK_Z + 0.045],
  wr: [1.36, KEYS.y1 + 0.06, DESK_Z + 0.035],
  tip: [1.47, KEYS.y1 + 0.0, DESK_Z + 0.02],
} as const;
const ASLEEP: Pose = layArm(layArm(SLUMPED, RIGHT_ARM, RIGHT_ARM_MARKS), LEFT_ARM, LEFT_ARM_MARKS);
/**
 * Halfway down: the arms already lie where they will sleep while the head is still up, so
 * blending from sitting to asleep never swings them out over the desk.
 */
const SETTLING: Pose = layArm(
  layArm(
    { ...SLUMPED, bend: 0.8, nod: 0.25, turn: SLUMPED.turn * 0.4, tilt: 0 },
    RIGHT_ARM,
    RIGHT_ARM_MARKS,
  ),
  LEFT_ARM,
  LEFT_ARM_MARKS,
);

/** A breath: the back rises a little and the head rolls a touch on the desk. */
const ASLEEP_IN: Pose = { ...ASLEEP, bend: ASLEEP.bend - 0.05, nod: ASLEEP.nod + 0.04 };
/** Head up, propped on his elbows, reading the screen. */
const READING: Pose = pose({
  ...SIT,
  bend: 0.45,
  nod: -0.05,
  lSwing: 1.05,
  lOut: 0.25,
  lElbow: 1.6,
  lTwist: 0.6,
  rSwing: 0.9,
  rOut: 0.2,
  rElbow: 1.2,
  rTwist: 0.4,
});
/** Turned in the chair toward the door at the knock. */
const TURNED: Pose = pose({
  ...SIT,
  bend: 0.15,
  turn: -1.0,
  twist: -0.5,
  lSwing: 0.55,
  lElbow: 0.9,
  rSwing: 0.6,
  rElbow: 1.0,
});
/** Woken: the same clothes and headphones, eyes open. */
const NEO_AWAKE: Look = { ...NEO_ASLEEP, face: NEO_FLAT.face };

// ---- Standing, walking, handing over the disc. Facing: yaw 0 looks along +y, PI along -y,
// PI/2 along -x (toward the side desk).
const STAND_AT_BOOK: V3 = [0.98, 1.37, 0];
const AT_CHOI: V3 = [1.32, 2.72, 0];
/** Where he stands when he gets up, between the desk and the chair he has pushed aside. */
const RISEN: V3 = [1.24, 1.08, 0];
/** On the way back from the door he goes round the chair on its left. */
const PASS: V3 = [1.0, 1.45, 0];

/**
 * The chair rolls aside to his right as he gets up, and in under him as he sits again, so his
 * walk never passes through it.
 */
const CHAIR = { black: 0.7, green: 0.2 };
const CHAIR_HOME = [SEAT[0], SEAT[1] + 0.02] as const;
const CHAIR_AWAY = [1.98, 1.32] as const;
const chairAt = (t: number): readonly [number, number] => {
  const u = between(t, 12.75, 13.35) * (1 - between(t, 20.5, 21.1));
  return [
    CHAIR_HOME[0] + (CHAIR_AWAY[0] - CHAIR_HOME[0]) * u,
    CHAIR_HOME[1] + (CHAIR_AWAY[1] - CHAIR_HOME[1]) * u,
  ];
};
const seatedAt = (t: number) => t < 12.75 || t > 20.9;
/** Facing that walks from `a` toward `b`. */
const heading = (a: V3, b: V3) => Math.atan2(-(b[0] - a[0]), b[1] - a[1]);
const CHOI_AT: V3 = [0.6, 2.68, 0];
const BOOK_MID: V3 = [(BOOK.x0 + BOOK.x1) / 2, (BOOK.y0 + BOOK.y1) / 2, DESK_Z + 0.05];
/** Where Neo's hand holds the disc out, and Choi's hand comes to meet it. */
const DISC_HANDOVER: V3 = [0.95, 2.7, 1.05];

const tipAt = (p: Pose, side: Side, at: V3, yaw: number, body: Look['body']): V3 => {
  const t = solve(pose({ ...p, yaw: p.yaw + yaw }), body).J[`${side}Tip`];
  return [at[0] + t[0], at[1] + t[1], at[2] + t[2]];
};
/** Brings whichever hand is nearer to the target, so the arm never crosses the body to get there. */
function nearestArm(
  base: Pose,
  target: V3,
  at: V3,
  yaw: number,
  look: Look,
  lean = false,
  not?: Side,
): { side: Side; pose: Pose } {
  const o = { at, yaw, lean, ...(look.body ? { body: look.body } : {}) };
  return (['l', 'r'] as const)
    .filter((side) => side !== not)
    .map((side) => {
      const q = reach(base, side, target, o);
      return { side, pose: q, err: gap(tipAt(q, side, at, yaw, look.body), target) };
    })
    .sort((a, b) => a.err - b.err)[0]!;
}

const BOOK_YAW = Math.PI / 2;
const BOOK_LEAN: Pose = { ...STAND, bend: 0.45, nod: 0.25 };
const gripL = nearestArm(
  BOOK_LEAN,
  [BOOK_MID[0], BOOK_MID[1] + 0.08, BOOK_MID[2]],
  STAND_AT_BOOK,
  BOOK_YAW,
  NEO_FLAT,
);
const gripR = nearestArm(
  gripL.pose,
  [BOOK_MID[0], BOOK_MID[1] - 0.08, BOOK_MID[2]],
  STAND_AT_BOOK,
  BOOK_YAW,
  NEO_FLAT,
  false,
  gripL.side,
);
const AT_BOOK: Pose = gripR.pose;
const DISC_HAND: Side = gripR.side;
const WELL: V3 = [BOOK.x0 + 0.26, BOOK.y0 + 0.13, DESK_Z + 0.06];
const DISC_OUT: Pose = reach(AT_BOOK, DISC_HAND, WELL, {
  at: STAND_AT_BOOK,
  yaw: BOOK_YAW,
  lean: false,
  ...(NEO_FLAT.body ? { body: NEO_FLAT.body } : {}),
});
const DISC_UP: Pose = reach(
  { ...BOOK_LEAN, bend: 0.25 },
  DISC_HAND,
  [WELL[0], WELL[1], WELL[2] + 0.22],
  {
    at: STAND_AT_BOOK,
    yaw: BOOK_YAW,
    lean: false,
    ...(NEO_FLAT.body ? { body: NEO_FLAT.body } : {}),
  },
);
const HAND_OUT: Pose = reach({ ...STAND, bend: 0.1 }, DISC_HAND, DISC_HANDOVER, {
  at: AT_CHOI,
  yaw: Math.PI / 2,
  lean: false,
  ...(NEO_FLAT.body ? { body: NEO_FLAT.body } : {}),
});

/** Steps from one place to another, one beat a quarter second, the legs cycling as they go. */
function walk(a: V3, b: V3, t0: number, t1: number, yaw: number): Beat[] {
  const out: Beat[] = [];
  for (let t = t0 + 0.25; t < t1 - 0.1; t += 0.25) {
    const u = (t - t0) / (t1 - t0);
    out.push({
      t,
      pose: sampleClip(WALK, t * 1.6),
      at: [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, 0],
      yaw,
      ease: 'linear',
    });
  }
  return out;
}

/** A 3.5 inch floppy at a screen point: a black square with a pale label and a metal shutter. */
function floppy(kit: SceneKit, p: Pt): void {
  const u = kit.iso.k / 54;
  const sq = (r: number): Pt[] => [
    [p[0] - r * u, p[1] - r * 0.6 * u],
    [p[0] + r * u, p[1] - r * 0.6 * u],
    [p[0] + r * u, p[1] + r * 0.6 * u],
    [p[0] - r * u, p[1] + r * 0.6 * u],
  ];
  kit.print.erase(polyPath(sq(3.2)));
  kit.print.fill(polyPath(sq(2.6)), { black: 0.95 });
  kit.print.erase(
    polyPath([
      [p[0] - 1.8 * u, p[1] + 0.1 * u],
      [p[0] + 1.8 * u, p[1] + 0.1 * u],
      [p[0] + 1.8 * u, p[1] + 1.3 * u],
      [p[0] - 1.8 * u, p[1] + 1.3 * u],
    ]),
  );
  kit.print.erase(
    polyPath([
      [p[0] - 0.9 * u, p[1] - 1.5 * u],
      [p[0] + 0.9 * u, p[1] - 1.5 * u],
      [p[0] + 0.9 * u, p[1] - 0.6 * u],
      [p[0] - 0.9 * u, p[1] - 0.6 * u],
    ]),
  );
}

/** A floppy lying flat on a surface, turned by `yaw`: black, with a pale label and a metal shutter. */
function floppyFlat(kit: SceneKit, x: number, y: number, z: number, yaw: number): void {
  const m = turned(x, y, yaw);
  const q = (pts: [number, number][]) => pts.map(([u, v]) => kit.iso.p(...m(u, v), z));
  const s = 0.045;
  kit.face(
    q([
      [-s, -s],
      [s, -s],
      [s, s],
      [-s, s],
    ]),
    { black: 0.92 },
    { outline: 0.3 },
  );
  kit.face(
    q([
      [-s * 0.7, s * 0.1],
      [s * 0.7, s * 0.1],
      [s * 0.7, s * 0.9],
      [-s * 0.7, s * 0.9],
    ]),
    {},
    { outline: 0.2, amp: 0.05 },
  );
  kit.face(
    q([
      [-s * 0.35, -s],
      [s * 0.35, -s],
      [s * 0.35, -s * 0.45],
      [-s * 0.35, -s * 0.45],
    ]),
    { blue: 0.12, black: 0.15 },
    { outline: 0.2, amp: 0.05 },
  );
}

/** A compact disc lying label down: a pale ring of foil with the hub punched through. */
function compactDisc(kit: SceneKit, at: V3, r = 0.06): void {
  const { iso, print } = kit;
  const c: V3 = [at[0], at[1], at[2] + 0.003];
  kit.face(iso.circle(c, r, 'xy', 24), { red: 0.3, green: 0.4, blue: 0.06 }, { outline: 0.45 });
  kit.face(
    iso.circle(c, r * 0.62, 'xy', 20),
    { red: 0.12, green: 0.16 },
    { outline: 0.2, amp: 0.05 },
  );
  print.erase(polyPath(iso.circle(c, r * 0.22, 'xy', 12)));
  kit.line([...iso.circle(c, r * 0.22, 'xy', 12), iso.circle(c, r * 0.22, 'xy', 12)[0]!], 0.25, {
    amp: 0,
    taper: 0,
  });
  // A glint of foil catching the screen.
  kit.line(
    [iso.p(c[0] + r * 0.35, c[1] - r * 0.6, c[2]), iso.p(c[0] + r * 0.7, c[1] - r * 0.2, c[2])],
    0.5,
    {
      amp: 0,
      ink: 'green',
    },
  );
}

/** A square of yellow sticky notes, a few curling sheets deep. */
function stickyNotes(kit: SceneKit, x: number, y: number, yaw: number): void {
  const m = turned(x, y, yaw);
  for (let i = 0; i < 3; i++) {
    const s = 0.038;
    const z = DESK_Z + 0.002 + i * 0.003;
    const d = i * 0.008;
    const q = [
      [-s + d, -s],
      [s + d, -s],
      [s + d, s],
      [-s + d, s],
    ].map(([u, v]) => kit.iso.p(...m(u!, v!), z));
    kit.face(q, { red: 0.25, green: 0.08 }, { outline: 0.25, amp: 0.05 });
  }
}

/**
 * The split ergonomic keyboard: two key fields toed in toward the centre, a palm rest
 * along the front, lying along x.
 */
function splitKeyboard(kit: SceneKit): void {
  const { iso } = kit;
  const { x0, x1, y0, y1 } = KEYS;
  const z = DESK_Z;
  const mid = (x0 + x1) / 2;
  // The case swells toward the front at the middle, where the halves meet.
  const outline: Pt[] = [
    iso.p(x0, y0 + 0.04, z + 0.03),
    iso.p(mid - 0.04, y0, z + 0.035),
    iso.p(mid + 0.04, y0, z + 0.035),
    iso.p(x1, y0 + 0.04, z + 0.03),
    iso.p(x1, y1 - 0.02, z + 0.02),
    iso.p(mid + 0.06, y1, z + 0.025),
    iso.p(mid - 0.06, y1, z + 0.025),
    iso.p(x0, y1 - 0.02, z + 0.02),
  ];
  const skirt: Pt[] = [
    iso.p(x0, y1 - 0.02, z),
    iso.p(mid - 0.06, y1, z),
    iso.p(mid + 0.06, y1, z),
    iso.p(x1, y1 - 0.02, z),
    iso.p(x1, y0 + 0.04, z),
    iso.p(x1, y0 + 0.04, z + 0.03),
    iso.p(x1, y1 - 0.02, z + 0.02),
    iso.p(mid + 0.06, y1, z + 0.025),
    iso.p(mid - 0.06, y1, z + 0.025),
    iso.p(x0, y1 - 0.02, z + 0.02),
  ];
  kit.face(skirt, { ...PALE_GREY, black: 0.25 }, { outline: 0.4 });
  kit.face(outline, PALE_GREY, { outline: 0.45 });
  // Two fields of keys, each turned a little toward the gap between them.
  for (const [cx, yaw] of [
    [x0 + 0.115, 0.12],
    [x1 - 0.115, -0.12],
  ] as const) {
    const m = turned(cx, y0 + 0.085, yaw);
    const at = (u: number, v: number) => iso.p(...m(u, v), z + 0.036);
    kit.face(
      [at(-0.1, -0.06), at(0.1, -0.06), at(0.1, 0.055), at(-0.1, 0.055)],
      { black: 0.2, blue: 0.06 },
      {
        outline: 0.25,
        amp: 0.05,
      },
    );
    for (let r = 1; r < 5; r++) {
      const v = -0.06 + r * 0.023;
      kit.line([at(-0.1, v), at(0.1, v)], 0.18, { amp: 0.02, taper: 0 });
    }
    for (let c = 1; c < 8; c++) {
      const u = -0.1 + c * 0.025;
      kit.line([at(u, -0.06), at(u, 0.055)], 0.12, { amp: 0.02, taper: 0 });
    }
  }
}

/** The beige ink-jet printer with its lid flipped up against the wall and its insides open. */
function openPrinter(kit: SceneKit): void {
  const { iso } = kit;
  const { x0, x1, y0, y1, h } = PRINTER;
  const z = DESK_Z;
  // The lid stands up from the back edge, leaning against the wall.
  kit.face(
    [
      iso.p(x0, y0 + 0.04, z + h),
      iso.p(x1, y0 + 0.04, z + h),
      iso.p(x1, y0 - 0.06, z + h + 0.3),
      iso.p(x0, y0 - 0.06, z + h + 0.3),
    ],
    { ...BEIGE, black: 0.04 },
    { outline: 0.45 },
  );
  kit.box(x0, y0, z, x1, y1, z + h, {
    top: BEIGE,
    left: { ...BEIGE, black: 0.16 },
    right: { ...BEIGE, black: 0.26 },
  });
  // The open well, dark inside, a coil of cable dumped in it.
  kit.face(
    iso.floor(x0 + 0.03, y0 + 0.05, x1 - 0.03, y1 - 0.1, z + h + 0.001),
    { black: 0.55, green: 0.25 },
    {
      outline: 0.3,
    },
  );
  for (let i = 0; i < 3; i++) {
    const c = iso.circle(
      [x0 + 0.17 + i * 0.03, y0 + 0.16, z + h + 0.004],
      0.06 - i * 0.012,
      'xy',
      16,
    );
    kit.line([...c, c[0]!], 0.3, { amp: 0.15, taper: 0 });
  }
  // Front panel: the paper slot, a strip of blue labels, a row of buttons.
  const front = quadMap(sideQuad(kit, '+y', y1, x0, x1, z, z + h));
  kit.line([front(0.1, 0.55), front(0.9, 0.55)], 0.5, { amp: 0, taper: 0 });
  kit.face(
    [front(0.08, 0.3), front(0.55, 0.3), front(0.55, 0.12), front(0.08, 0.12)],
    { blue: 0.55 },
    {
      outline: 0.2,
      amp: 0.05,
    },
  );
  for (let i = 0; i < 4; i++) {
    const [bx, by] = front(0.66 + i * 0.07, 0.22);
    kit.print.fill(polyPath(ellipsePoints(bx, by, 0.7, 0.5, 6)), { black: 0.6 });
  }
}

/** The stereo at the end of the desk: a black cassette deck under a CD player. */
function stereo(kit: SceneKit): void {
  const { print } = kit;
  const { x0, x1, y0, y1, h } = DECK;
  // Dark from ink mixes rather than a flat black tint, which prints as grey noise.
  const black = {
    top: { black: 0.5, blue: 0.5, green: 0.3 },
    left: { black: 0.62, blue: 0.55, green: 0.35 },
    right: { black: 0.72, blue: 0.6, green: 0.4 },
  };
  kit.box(x0, y0, DESK_Z, x1, y1, DESK_Z + h, black);
  kit.box(x0 + 0.01, y0 + 0.02, DESK_Z + h, x1 - 0.01, y1 - 0.02, DESK_Z + h + 0.07, black);
  const face = quadMap(sideQuad(kit, '+y', y1, x0, x1, DESK_Z, DESK_Z + h));
  // The tape well.
  kit.face(
    [face(0.52, 0.85), face(0.94, 0.85), face(0.94, 0.25), face(0.52, 0.25)],
    { black: 0.3, green: 0.2 },
    {
      outline: 0.4,
    },
  );
  // The readout window; its digits are lit in a moving layer.
  kit.face(
    [face(0.06, 0.62), face(0.44, 0.62), face(0.44, 0.25), face(0.06, 0.25)],
    { black: 0.95 },
    {
      outline: 0.3,
    },
  );
  for (let i = 0; i < 5; i++) {
    const [bx, by] = face(0.08 + i * 0.075, 0.82);
    print.fill(polyPath(ellipsePoints(bx, by, 0.8, 0.5, 6)), { black: 0.4 });
  }
  const top = quadMap(
    sideQuad(kit, '+y', y1 - 0.02, x0 + 0.01, x1 - 0.01, DESK_Z + h, DESK_Z + h + 0.07),
  );
  kit.line([top(0.1, 0.5), top(0.6, 0.5)], 0.6, { amp: 0, taper: 0 });
}

/** A power strip on the desk, its sockets packed with plugs. */
function powerStrip(kit: SceneKit, x: number, y: number, yaw: number, n = 5): void {
  const m = turned(x, y, yaw);
  rbox(kit, x, y, DESK_Z, 0.32, 0.06, 0.035, yaw, { black: 0.12 }, { outline: 0.35 });
  for (let i = 0; i < n; i++) {
    const [px, py] = m(-0.13 + i * 0.065, 0);
    rbox(kit, px, py, DESK_Z + 0.035, 0.035, 0.035, 0.03, yaw, { black: 0.75 }, { outline: 0.25 });
  }
}

/** A bare circuit board: green, with chips and a row of pins. */
function board(kit: SceneKit, x: number, y: number, yaw: number, w = 0.2, d = 0.14): void {
  const m = turned(x, y, yaw);
  const q = (u: number, v: number) => kit.iso.p(...m(u, v), DESK_Z + 0.006);
  kit.face(
    [q(-w / 2, -d / 2), q(w / 2, -d / 2), q(w / 2, d / 2), q(-w / 2, d / 2)],
    { green: 0.65, black: 0.1 },
    {
      outline: 0.3,
    },
  );
  for (const [u, v, a, b] of [
    [-0.05, -0.02, 0.035, 0.025],
    [0.04, 0.02, 0.025, 0.02],
  ] as const)
    kit.face(
      [q(u - a, v - b), q(u + a, v - b), q(u + a, v + b), q(u - a, v + b)],
      { black: 0.9 },
      { outline: 0.2 },
    );
  kit.line([q(-w / 2 + 0.02, d / 2 - 0.015), q(w / 2 - 0.02, d / 2 - 0.015)], 0.3, {
    amp: 0,
    taper: 0,
  });
}

/** Over-ear headphones lying on the desk, the band bent between the cups. */
function headphones(kit: SceneKit, at: V3): void {
  const { iso } = kit;
  const cups: V3[] = [
    [at[0], at[1], at[2] + 0.015],
    [at[0] + 0.2, at[1], at[2] + 0.015],
  ];
  const band = [0, 1, 2, 3, 4, 5, 6].map((i) =>
    iso.pv([
      at[0] + (i / 6) * 0.2,
      at[1] - 0.04 - Math.sin((i / 6) * Math.PI) * 0.08,
      at[2] + 0.02,
    ]),
  );
  kit.line(band, 0.7, { amp: 0, taper: 0 });
  for (const c of cups) kit.face(iso.circle(c, 0.045, 'xy', 14), { black: 0.95 }, { outline: 0.4 });
}

/** Choi and Dujour: in at the door, across to Neo; Choi takes the disc; out again. */
function guests(): MotionDef[] {
  const yawIn = -Math.PI / 2 + 0.1;
  const yawToNeo = -Math.PI / 2 + 0.06;
  const yawOut = Math.PI / 2;
  const gait = (t: number) => sampleClip(WALK, t * 1.6);
  const choiTake = nearestArm({ ...STAND, bend: 0.05 }, DISC_HANDOVER, CHOI_AT, yawToNeo, CHOI);
  const choiBeats: Beat[] = [
    { t: 11.9, pose: gait(11.9), at: [0.1, 2.95, 0], yaw: yawIn, ease: 'linear' },
    ...walk([0.1, 2.95, 0], CHOI_AT, 12.0, 13.4, yawIn),
    { t: 13.4, pose: STAND, at: CHOI_AT, yaw: yawIn },
    { t: 13.9, pose: STAND, yaw: yawToNeo },
    { t: 16.4, pose: STAND },
    { t: 17.7, pose: choiTake.pose },
    { t: 18.3, pose: choiTake.pose },
    { t: 18.5, pose: STAND },
    { t: 18.7, pose: STAND, yaw: yawOut },
    ...walk(CHOI_AT, [0.1, 2.95, 0], 18.7, 19.6, yawOut),
    { t: 19.6, pose: STAND, at: [0.1, 2.95, 0], yaw: yawOut },
  ];
  const DUJOUR_AT: V3 = [0.62, 2.24, 0];
  const yawDuj = -0.57;
  const dujourBeats: Beat[] = [
    { t: 12.2, pose: gait(12.2), at: [0.1, 2.68, 0], yaw: yawIn, ease: 'linear' },
    ...walk([0.1, 2.68, 0], DUJOUR_AT, 12.3, 13.7, yawIn),
    { t: 13.7, pose: STAND, at: DUJOUR_AT, yaw: yawIn },
    { t: 14.3, pose: STAND, yaw: yawDuj },
    { t: 18.6, pose: STAND },
    { t: 18.9, pose: STAND, yaw: yawOut },
    ...walk(DUJOUR_AT, [0.1, 2.68, 0], 18.9, 19.6, yawOut),
    { t: 19.6, pose: STAND, at: [0.1, 2.68, 0], yaw: yawOut },
  ];
  return [
    actor(CHOI, choiBeats, { visible: (t) => t >= 11.9 && t <= 19.6 }),
    actor(DUJOUR, dujourBeats, {
      visible: (t) => t >= 12.2 && t <= 19.6,
      after: (kit, _t, s) => {
        const { J, F } = placed(kit, s).sk;
        const tat = placed(kit, s).project(
          add(mix3(J.lSh, J.lEl, 0.32), apply(F.lArm, [-0.02, 0.04, 0])),
        );
        whiteRabbit(kit.print, tat[0] - 2, tat[1] - 2.2, 4, {
          seed: 17,
          flip: true,
          outline: 0.45,
        });
      },
    }),
  ];
}

/**
 * Thomas Anderson's flat, the night it starts: asleep across the desk with his headphones
 * on, the one screen typing to him, the desk buried in hardware, discs and cables. He wakes
 * and reads it, a knock comes, and the door opens on Choi and Dujour, the white rabbit
 * tattooed on her shoulder.
 */
export const wakeUpNeo: SceneDef = {
  id: 'wake-up-neo',
  room: { w: W, d: D, h: H },
  k: 58,
  seed: 1102,
  loop: LOOP,
  poster: 13.5,
  draw(kit) {
    const { iso, print } = kit;
    const r = kit.fixed;

    // ---- Shell: slab, floorboards, the back wall and the side wall with the door.
    const t = 0.16;
    kit.face([iso.p(-t, D, -0.4), iso.p(W, D, -0.4), iso.p(W, D, 0), iso.p(-t, D, 0)], {
      green: 0.6,
      blue: 0.45,
      black: 0.45,
    });
    kit.face([iso.p(W, -t, -0.4), iso.p(W, D, -0.4), iso.p(W, D, 0), iso.p(W, -t, 0)], {
      green: 0.55,
      blue: 0.55,
      black: 0.6,
    });
    const floorPts = iso.floor(0, 0, W, D);
    kit.face(floorPts, FLOOR);
    const floorClip = polyPath(floorPts);
    const fc = iso.p(1.4, 1.3, 0);
    steppedLight(
      print,
      3,
      (i) => ellipsePoints(fc[0], fc[1], 70 - i * 20, 35 - i * 10, 36),
      (i, n) => lightTones(FLOOR, { green: 0.3, red: 0.1, black: 0.08 }, (i + 1) / n),
      { knockout: true, clip: floorClip, seed: kit.seed() },
    );
    for (let y = 0.22; y < D; y += 0.22)
      kit.line([iso.p(0, y, 0), iso.p(W, y, 0)], 0.3, { amp: 0.15, taper: 0.02 });
    for (let i = 0; i < 22; i++) {
      const y = Math.floor(r() * 16) * 0.22;
      const x = 0.3 + r() * (W - 0.6);
      kit.line([iso.p(x, y, 0), iso.p(x, y + 0.22, 0)], 0.25, { amp: 0.05 });
    }

    const backPts = iso.wallX(0, 0, W, 0, H);
    kit.face(backPts, WALL);
    const backClip = polyPath(backPts);
    kit.face([iso.p(-t, -t, H), iso.p(W, -t, H), iso.p(W, 0, H), iso.p(0, 0, H)], { black: 1 });
    kit.face([iso.p(W, -t, 0), iso.p(W, 0, 0), iso.p(W, 0, H), iso.p(W, -t, H)], {
      green: 0.55,
      blue: 0.55,
      black: 0.6,
    });
    const side: Pt[] = iso.wallY(0, 0, D, 0, H);
    kit.face(side, WALL_SIDE);
    const sideClip = polyPath(side);
    kit.face(
      [iso.p(-t, -t, H), iso.p(0, 0, H), iso.p(0, D, H), iso.p(-t, D, H)],
      { black: 1 },
      { outline: 0.6 },
    );
    kit.face([iso.p(-t, D, 0), iso.p(0, D, 0), iso.p(0, D, H), iso.p(-t, D, H)], {
      green: 0.6,
      blue: 0.45,
      black: 0.45,
    });
    // Damp streaks running down from the ceiling.
    for (let i = 0; i < 14; i++) {
      const x = 0.15 + r() * (W - 0.3);
      const z = 1.7 + r() * 0.75;
      kit.line([iso.p(x, 0.002, z), iso.p(x + 0.015, 0.002, z - 0.12 - r() * 0.2)], 0.35, {
        amp: 0.25,
        ink: 'green',
      });
    }

    // Screen light on the walls behind the desk, then the planking over it.
    const g = iso.p(MONITOR[0], 0, DESK_Z + 0.4);
    steppedLight(
      print,
      4,
      (i) => ellipsePoints(g[0], g[1], 64 - i * 14, 46 - i * 10, 36),
      (i, n) => lightTones(WALL, GLOW, (i + 1) / n),
      { knockout: true, clip: backClip, seed: kit.seed() },
    );
    const sg = iso.p(0, 1.2, 1.1);
    steppedLight(
      print,
      2,
      (i) => ellipsePoints(sg[0], sg[1], 40 - i * 12, 40 - i * 12, 30),
      (i, n) => lightTones(WALL_SIDE, GLOW, ((i + 1) / n) * 0.6),
      { knockout: true, clip: sideClip, seed: kit.seed() },
    );
    planks(kit, quadMap(sideQuad(kit, '+y', 0, 0, W, 0, H)), 34, 0.26);

    // The doorway in the side wall: frame and a dark hall; the door itself moves.
    kit.face(iso.wallY(0.002, DOOR.y0, DOOR.y1, 0, DOOR.h), { green: 0.4, blue: 0.3, black: 0.55 });
    kit.box(0, DOOR.y0 - 0.06, 0, 0.05, DOOR.y0, DOOR.h + 0.06, OAK);
    kit.box(0, DOOR.y1, 0, 0.05, DOOR.y1 + 0.06, DOOR.h + 0.06, OAK);
    kit.box(0, DOOR.y0 - 0.05, DOOR.h, 0.05, DOOR.y1 + 0.05, DOOR.h + 0.08, OAK);

    // Clippings pinned over the left of the desk: stories about a man called Morpheus.
    for (let i = 0; i < 3; i++) {
      const x0 = 0.15 + i * 0.3 + r() * 0.06;
      const z0 = 1.25 + r() * 0.3;
      const q = [
        iso.p(x0, 0.003, z0),
        iso.p(x0 + 0.22, 0.003, z0),
        iso.p(x0 + 0.22, 0.003, z0 + 0.28),
        iso.p(x0, 0.003, z0 + 0.28),
      ];
      kit.face(q, { red: 0.05, green: 0.07 }, { outline: 0.3, amp: 0.1 });
      const m = quadMap(q);
      for (let l = 0; l < 6; l++)
        kit.line([m(0.12, 0.2 + l * 0.12), m(0.5 + r() * 0.35, 0.2 + l * 0.12)], 0.14, {
          amp: 0.02,
        });
    }

    for (let y = 0.14; y < D; y += 0.14)
      kit.line([iso.p(0, y, 0), iso.p(0, y, H)], 0.26, { amp: 0.2, taper: 0.02 });

    // A shelf over the monitor, a long red case along it.
    kit.box(0.95, 0, DESK_Z + 0.66, 2.05, 0.24, DESK_Z + 0.69, OAK, { outline: 0.5 });
    for (const x of [1.05, 1.9])
      kit.box(x, 0, DESK_Z + 0.55, x + 0.03, 0.03, DESK_Z + 0.66, { black: 0.7 });
    kit.box(1.02, 0.03, DESK_Z + 0.69, 1.86, 0.22, DESK_Z + 0.8, {
      top: { red: 0.55, blue: 0.25, black: 0.25 },
      left: { red: 0.7, blue: 0.3, black: 0.35 },
      right: { red: 0.6, blue: 0.3, black: 0.5 },
    });
    discCases(kit, 1.9, 0.04, DESK_Z + 0.69, 5);

    // ---- The window over the bed: night glass behind half-drawn venetian blinds.
    const win = sideQuad(kit, '+y', 0.004, BLINDS.x0, BLINDS.x1, BLINDS.z0, BLINDS.z1);
    kit.face(win, { blue: 0.6, green: 0.2, black: 0.45 }, { outline: 0.5 });
    const wm = quadMap(win);
    for (let i = 0; i < 16; i++) {
      const v = 1 - i * 0.047;
      kit.line([wm(0.02, v), wm(0.98, v)], 0.3, { amp: 0.04, taper: 0 });
    }
    kit.line([wm(0.5, 1), wm(0.5, 0.25)], 0.2, { amp: 0, taper: 0 });
    kit.box(BLINDS.x0 - 0.06, 0, BLINDS.z0 - 0.06, BLINDS.x1 + 0.06, 0.05, BLINDS.z0, OAK);
    kit.box(BLINDS.x0 - 0.06, 0, BLINDS.z1, BLINDS.x1 + 0.06, 0.07, BLINDS.z1 + 0.07, OAK);
    for (const x of [BLINDS.x0 - 0.06, BLINDS.x1])
      kit.box(x, 0, BLINDS.z0, x + 0.06, 0.05, BLINDS.z1, OAK);

    // Over the stereo: a poster, curling at one corner.
    const post = sideQuad(kit, '+y', 0.004, 2.3, 2.7, 1.3, 2.0);
    kit.face(post, { red: 0.35, green: 0.1, black: 0.5 }, { outline: 0.4, amp: 0.1 });
    const pm2 = quadMap(post);
    kit.line([pm2(0.15, 0.85), pm2(0.85, 0.85)], 0.5, { amp: 0.02 });
    for (let l = 0; l < 4; l++)
      kit.line([pm2(0.2, 0.55 - l * 0.1), pm2(0.8, 0.55 - l * 0.1)], 0.15, { amp: 0.02 });

    // ---- The desk: a long run under the back wall, a return down the side wall to his left and
    // a short one to his right.
    const deskTop = (d: { x0: number; x1: number; y0: number; y1: number }) =>
      kit.box(d.x0, d.y0, DESK_Z - 0.04, d.x1, d.y1, DESK_Z, {
        top: DESK,
        left: { ...DESK, black: 0.55 },
        right: { ...DESK, black: 0.7 },
      });
    for (const [lx, ly] of [
      [BACK_DESK.x1 - 0.05, 0.05],
      [0.7, SIDE_DESK.y1 - 0.05],
      [0.05, SIDE_DESK.y1 - 0.05],
      // Where the side desk meets the back desk, clear of the knee space in front of his chair.
      [SIDE_DESK.x1 - 0.06, DESK_EDGE - 0.03],
    ] as const)
      kit.box(lx, ly, 0, lx + 0.05, ly + 0.05, DESK_Z - 0.04, { black: 0.8 });
    // Under the desk: a tower on its side and a crate of parts, clear of his feet.
    kit.box(0.4, 0.08, 0, 0.62, 0.52, 0.46, { red: 0.12, green: 0.16, black: 0.22 });
    openBox(kit, 2.25, 0.1, 0, 0.36, 0.4, 0.32);
    deskTop(BACK_DESK);
    deskTop(SIDE_DESK);
    const deskClip = new Path2D();
    for (const d of [BACK_DESK, SIDE_DESK, RIGHT_DESK])
      deskClip.addPath(polyPath(iso.floor(d.x0, d.y0, d.x1, d.y1, DESK_Z)));
    const dg = iso.p(MONITOR[0], 0.6, DESK_Z);
    steppedLight(
      print,
      3,
      (i) => ellipsePoints(dg[0], dg[1], 48 - i * 13, 22 - i * 6, 30),
      (i, n) => lightTones(DESK, GLOW, (i + 1) / n),
      { knockout: true, clip: deskClip, seed: kit.seed() },
    );

    // Far left, in the corner: power strips and a nest of cables, a grey drive, a tray of parts.
    for (let i = 0; i < 8; i++)
      cable(
        kit,
        [0.05 + r() * 0.4, 0.05 + r() * 0.2],
        [0.2 + r() * 0.7, 0.2 + r() * 0.5],
        DESK_Z + 0.002,
        0.3,
        0.3,
      );
    powerStrip(kit, 0.25, 0.12, 0.15);
    powerStrip(kit, 0.45, 0.32, -0.5, 4);
    kit.box(0.08, 0.44, DESK_Z, 0.32, 0.7, DESK_Z + 0.09, {
      top: PALE_GREY,
      left: { black: 0.2 },
      right: { black: 0.3 },
    });
    board(kit, 0.22, 0.83, 0.3);
    // A tray of parts, red and black, and an external drive behind it.
    kit.box(0.52, 0.06, DESK_Z, 0.76, 0.3, DESK_Z + 0.14, {
      top: BEIGE,
      left: { ...BEIGE, black: 0.15 },
      right: { ...BEIGE, black: 0.26 },
    });
    rbox(
      kit,
      0.66,
      0.6,
      DESK_Z,
      0.26,
      0.24,
      0.04,
      0.35,
      { red: 0.3, green: 0.28, black: 0.1 },
      { outline: 0.4 },
    );
    for (const [x, y, tone] of [
      [0.6, 0.56, { red: 0.7, blue: 0.2 }],
      [0.7, 0.62, { black: 0.85 }],
      [0.64, 0.68, { red: 0.5, black: 0.3 }],
    ] as const)
      rbox(kit, x, y, DESK_Z + 0.04, 0.07, 0.05, 0.03, 0.6, tone, { outline: 0.25 });
    discCases(kit, 0.82, 0.78, DESK_Z, 2);
    board(kit, 0.88, 0.3, -0.2, 0.16, 0.12);

    // The monitor, the split keyboard in front of it, and what lies about his head.
    monitor(kit);
    splitKeyboard(kit);
    floppyFlat(kit, 1.76, 0.14, DESK_Z + 0.002, 0.3);
    stickyNotes(kit, 1.68, 0.06, -0.2);
    stickyNotes(kit, 1.88, 0.56, 0.4);
    compactDisc(kit, CD);
    // The mouse pad and mouse, just past where his head lies.
    kit.face(
      iso.floor(MOUSE_PAD.x0, MOUSE_PAD.y0, MOUSE_PAD.x1, MOUSE_PAD.y1, DESK_Z + 0.003),
      { blue: 0.6, black: 0.35 },
      { outline: 0.3 },
    );
    const mp = iso.p(1.86, 0.69, DESK_Z + 0.02);
    const u = iso.k / 48;
    kit.face(ellipsePoints(mp[0], mp[1], 2.4 * u, 1.4 * u, 14, 0.45), PALE_GREY, { outline: 0.35 });
    cable(kit, [1.86, 0.64], [1.8, 0.3], DESK_Z + 0.002, 0.1, 0.25);
    openPrinter(kit);
    stereo(kit);
    // Cables strung along the back of the desk.
    for (const [x0, y0, x1, y1] of [
      [0.95, 0.12, 1.15, 0.06],
      [1.6, 0.04, 1.95, 0.06],
      [2.3, 0.3, 2.38, 0.2],
    ] as const)
      cable(kit, [x0, y0], [x1, y1], DESK_Z + 0.002, 0.12, 0.25);

    rightReturn(kit);

    // Down the side wall to his left: the router with red lamps, a phone, the hollowed book, a
    // little screen, a second keyboard, a mug, a bowl, papers.
    const router = gearBox(kit, ROUTER[0], ROUTER[1], DESK_Z, 0.26, 0.2, 0.07, 3);
    for (const [x, y] of router) print.fill(polyPath(ellipsePoints(x, y, 0.4, 0.3, 8)), { red: 1 });
    deskPhone(kit, 0.44, 1.0, DESK_Z);
    // The hollowed book: a worn red cloth cover, a title in a box, lying shut.
    kit.box(
      BOOK.x0,
      BOOK.y0,
      DESK_Z,
      BOOK.x1,
      BOOK.y1,
      DESK_Z + 0.04,
      {
        top: { red: 0.55, blue: 0.2, black: 0.25 },
        left: { red: 0.4, black: 0.3 },
        right: { red: 0.3, black: 0.4 },
      },
      { outline: 0.4 },
    );
    kit.line(
      [
        iso.p(BOOK.x0 + 0.06, BOOK.y0 + 0.08, DESK_Z + 0.041),
        iso.p(BOOK.x1 - 0.06, BOOK.y0 + 0.08, DESK_Z + 0.041),
      ],
      0.3,
      { amp: 0, taper: 0 },
    );
    kit.line(
      [
        iso.p(BOOK.x0 + 0.06, BOOK.y0 + 0.14, DESK_Z + 0.041),
        iso.p(BOOK.x1 - 0.12, BOOK.y0 + 0.14, DESK_Z + 0.041),
      ],
      0.2,
      { amp: 0, taper: 0 },
    );
    const small = crt(kit, [0.17, 1.72, DESK_Z], '+x', 0.26, {
      body: PALE_GREY,
      glass: { blue: 0.7, black: 0.3 },
    });
    for (let l = 0; l < 4; l++)
      kit.line([small.screen(0.12, 0.2 + l * 0.15), small.screen(0.7, 0.2 + l * 0.15)], 0.2, {
        amp: 0,
      });
    keyboard(kit, [0.53, 1.82, DESK_Z], '+x', BEIGE);
    mug(kit, 0.62, 1.52, DESK_Z);
    cerealBowl(kit, 0.32, 2.12);
    papers(kit, 0.55, 2.15, DESK_Z + 0.001, 2, 0.1);

    // ---- The bed under the window, sheets pushed back.
    const bed = { x0: 2.95, x1: 4.5, y0: 0.06, y1: 1.12 };
    kit.box(bed.x0, bed.y0, 0, bed.x1, bed.y1, 0.3, {
      top: OAK,
      left: { ...OAK, black: 0.25 },
      right: { ...OAK, black: 0.35 },
    });
    kit.box(bed.x0 + 0.03, bed.y0 + 0.03, 0.3, bed.x1 - 0.03, bed.y1 - 0.03, 0.45, {
      top: {},
      left: { blue: 0.12 },
      right: { blue: 0.2 },
    });
    kit.face(
      [
        iso.p(2.95, 0.3, 0.47),
        iso.p(3.9, 0.15, 0.5),
        iso.p(4.15, 0.5, 0.46),
        iso.p(4.0, 1.15, 0.44),
        iso.p(2.95, 1.15, 0.3),
      ],
      { green: 0.6, blue: 0.3, black: 0.35 },
    );
    for (let i = 0; i < 4; i++)
      kit.line(
        [iso.p(3.1 + i * 0.2, 0.4 + r() * 0.2, 0.48), iso.p(3.3 + i * 0.22, 1.05, 0.45)],
        0.3,
        {
          amp: 0.3,
        },
      );
    kit.face(
      [
        iso.p(4.05, 0.12, 0.45),
        iso.p(4.45, 0.12, 0.45),
        iso.p(4.45, 0.62, 0.45),
        iso.p(4.05, 0.62, 0.45),
        iso.p(4.05, 0.62, 0.58),
        iso.p(4.45, 0.12, 0.6),
      ],
      { blue: 0.1 },
    );
    // Floor: clothes, boxes, a power strip feeding half the room, books, takeaway boxes, shoes.
    kit.face(
      [
        iso.p(2.85, 1.4, 0.01),
        iso.p(3.35, 1.3, 0.04),
        iso.p(3.45, 1.7, 0.03),
        iso.p(2.95, 1.8, 0.01),
      ],
      {
        green: 0.5,
        black: 0.35,
      },
    );
    openBox(kit, 3.3, 2.5, 0, 0.5, 0.4, 0.34);
    magazines(kit, 4.2, 1.7, 0.005, 3);
    kit.box(1.5, 2.75, 0, 1.85, 2.81, 0.04, BEIGE, { outline: 0.35 });
    for (let i = 0; i < 5; i++)
      cable(kit, [1.55 + i * 0.07, 2.78], [0.3 + r() * 0.4, 1.9 + r() * 0.5], 0.004, 0.3, 0.3);
    kit.face(
      [
        iso.p(1.9, 1.95, 0.01),
        iso.p(2.4, 1.85, 0.04),
        iso.p(2.5, 2.25, 0.03),
        iso.p(2.0, 2.35, 0.01),
      ],
      {
        red: 0.35,
        blue: 0.3,
        black: 0.3,
      },
    );
    kit.box(0.95, 2.45, 0, 1.2, 2.7, 0.28, { red: 0.15, green: 0.3, black: 0.3 });
    for (let i = 0; i < 5; i++)
      kit.box(
        1.5,
        2.2,
        i * 0.045,
        1.95,
        2.5,
        (i + 1) * 0.045,
        i % 2 ? { red: 0.5, blue: 0.2 } : { green: 0.5, black: 0.2 },
        {
          outline: 0.3,
        },
      );
    kit.box(2.9, 1.9, 0, 3.2, 2.15, 0.08, { red: 0.25, green: 0.3 }, { outline: 0.3 });
    kit.box(3.3, 1.95, 0, 3.45, 2.1, 0.06, { black: 0.7 });
    kit.box(3.6, 2.05, 0, 3.75, 2.2, 0.06, { black: 0.7 });
  },
  motion: [
    // The screen types to him, one glyph at a time, with a blinking cursor.
    {
      fps: 12,
      draw(kit, t) {
        const { print } = kit;
        const m = monitor(kit);
        const line = [...LINES].reverse().find((l) => t >= l.at);
        if (!line) return;
        const shown = Math.min(line.n, Math.floor((t - line.at) * TYPE_RATE));
        let x = 0.1;
        for (let c = 0; c < shown; c++) {
          if (c % 6 === 4) {
            x += 0.035;
            continue;
          }
          const u0 = x;
          printGlyph(print, line.seed + c, (u, v) => m.screen(u0 + u * 0.045, 0.16 + v * 0.1), {
            w: 0.4,
            strokeSeed: 5 + c,
          });
          x += 0.055;
        }
        if (Math.floor(t * 3) % 2 === 0 || shown < line.n) {
          const a = m.screen(x + 0.01, 0.16);
          const b = m.screen(x + 0.035, 0.16);
          const c = m.screen(x + 0.035, 0.27);
          const d = m.screen(x + 0.01, 0.27);
          print.ink(polyPath([a, b, c, d]), 'green');
        }
      },
    },
    // The door: the knocks jolt it, then it swings open on the hall and shuts again behind the guests.
    {
      fps: 12,
      draw(kit, t) {
        const { iso, print } = kit;
        const open = between(t, ...DOOR_OPENS) * (1 - between(t, ...DOOR_SHUTS));
        if (open > 0.05) {
          kit.face(
            iso.wallY(0.003, DOOR.y0, DOOR.y1, 0, DOOR.h),
            { red: 0.12, green: 0.2 },
            { outline: 0.4 },
          );
          const lc = iso.p(0.6, (DOOR.y0 + DOOR.y1) / 2, 0);
          steppedLight(
            print,
            3,
            (i) => [
              iso.p(0.02, DOOR.y0 + 0.05 * i, 0),
              iso.p(0.02, DOOR.y1 - 0.05 * i, 0),
              [lc[0] + 30 - i * 8, lc[1] + 10],
              [lc[0] + 18 - i * 8, lc[1] - 4],
            ],
            (i) => ({ red: 0.1 - i * 0.03, green: 0.18 - i * 0.05 }),
            { knockout: true, seed: 13 },
          );
        }
        // The door, swung open toward the back wall from its far hinge; each knock jolts it.
        const swing = open * 1.25;
        const knocking = KNOCKS.some((k) => t >= k && t < k + 0.1);
        const jolt = knocking ? 0.6 : 0;
        const hinge = DOOR.y0;
        const panel: Pt[] = [
          iso.p(0.02, hinge, 0),
          iso.p(0.02 + Math.sin(swing) * 0.62, hinge + Math.cos(swing) * 0.62, 0),
          iso.p(0.02 + Math.sin(swing) * 0.62, hinge + Math.cos(swing) * 0.62, DOOR.h),
          iso.p(0.02, hinge, DOOR.h),
        ].map(([x, y]) => [x + jolt, y] as const);
        kit.face(panel, { red: 0.3, green: 0.36, black: 0.2 });
        const pm = quadMap(panel);
        for (const [v0, v1] of [
          [0.08, 0.45],
          [0.55, 0.92],
        ] as const)
          kit.face(
            [pm(0.12, v0), pm(0.88, v0), pm(0.88, v1), pm(0.12, v1)],
            { red: 0.36, green: 0.42, black: 0.26 },
            { outline: 0.35 },
          );
        // 101, painted on the top panel.
        const digit = (u: number, strokes: [number, number][][]) => {
          for (const st of strokes)
            kit.line(
              st.map(([a, b]) => pm(u + a * 0.08, 0.16 + b * 0.08)),
              0.34,
              { amp: 0.02, taper: 0.1 },
            );
        };
        const one: [number, number][][] = [
          [
            [0.2, 0.25],
            [0.5, 0],
            [0.5, 1],
          ],
        ];
        digit(0.3, one);
        digit(0.42, [
          [
            [0.5, 0],
            [0.1, 0.25],
            [0.1, 0.75],
            [0.5, 1],
            [0.9, 0.75],
            [0.9, 0.25],
            [0.5, 0],
          ],
        ]);
        digit(0.54, one);
        const [kx, ky] = pm(0.82, 0.5);
        print.fill(polyPath(ellipsePoints(kx, ky, 0.9, 0.7, 10)), {
          red: 0.4,
          green: 0.45,
          black: 0.4,
        });
        if (KNOCKS.some((k) => t >= k && t < k + 0.25)) {
          // The sound of the knock: short strokes bursting off the door.
          const [cx, cy] = pm(0.5, 0.4);
          for (let i = 0; i < 5; i++) {
            const a = -0.9 + i * 0.45;
            kit.line(
              [
                [cx + Math.cos(a) * 8, cy + Math.sin(a) * 8],
                [cx + Math.cos(a) * 13, cy + Math.sin(a) * 13],
              ],
              0.5,
              { amp: 0.05 },
            );
          }
        }
      },
    },
    // The book: shut until Neo opens it, a well cut in the pages and a floppy lying in it.
    {
      fps: 12,
      draw(kit, t) {
        const { iso, print } = kit;
        const open = between(t, 14.9, 15.3) * (1 - between(t, 16.0, 16.3));
        if (open < 0.05) return;
        const z = DESK_Z + 0.04;
        const q = [
          iso.p(BOOK.x0, BOOK.y0, z),
          iso.p(BOOK.x1, BOOK.y0, z),
          iso.p(BOOK.x1, BOOK.y1, z),
          iso.p(BOOK.x0, BOOK.y1, z),
        ];
        print.erase(polyPath(q));
        const bm = quadMap(q);
        kit.face(
          [bm(0.02, 0.05), bm(0.5, 0.05), bm(0.5, 0.95), bm(0.02, 0.95)],
          {},
          { outline: 0.4 },
        );
        kit.face(
          [bm(0.5, 0.05), bm(0.98, 0.05), bm(0.98, 0.95), bm(0.5, 0.95)],
          {},
          { outline: 0.4 },
        );
        for (let l = 0; l < 6; l++)
          kit.line([bm(0.08, 0.15 + l * 0.12), bm(0.44, 0.15 + l * 0.12)], 0.14, { amp: 0.01 });
        kit.face(
          [bm(0.58, 0.2), bm(0.92, 0.2), bm(0.92, 0.8), bm(0.58, 0.8)],
          { black: 0.8 },
          { outline: 0.3 },
        );
        if (t < 15.6) floppy(kit, iso.pv([BOOK.x0 + 0.26, BOOK.y0 + 0.13, z + 0.01]));
        // A roll of notes tucked in the well beside it.
        kit.face(
          [bm(0.6, 0.55), bm(0.9, 0.55), bm(0.9, 0.78), bm(0.6, 0.78)],
          { green: 0.5, black: 0.1 },
          { outline: 0.3 },
        );
      },
    },
    // Choi and Dujour: in at the door, over to Neo; Choi takes the disc; out again.
    ...guests(),
    // Neo: asleep to music through the first half; the knock wakes him; he takes the disc out of
    // the book on the side desk, gives it to Choi at the door, and goes back to his headphones.
    actor(
      NEO_ASLEEP,
      [
        { t: 0, pose: ASLEEP, at: SEAT, yaw: NEO_YAW },
        { t: 1.8, pose: ASLEEP_IN },
        { t: 3.6, pose: ASLEEP },
        { t: 5.4, pose: ASLEEP_IN },
        { t: 7.2, pose: ASLEEP },
        { t: 8.6, pose: ASLEEP_IN },
        // Still asleep through the knocks; the last one lifts his head.
        { t: 9.6, pose: ASLEEP },
        { t: 10.2, pose: SETTLING },
        { t: WAKES, pose: READING, look: NEO_AWAKE },
        { t: 11.6, pose: READING },
        { t: 12.2, pose: TURNED },
        { t: 12.7, pose: TURNED },
        { t: 13.2, pose: STAND, at: RISEN },
        ...walk(RISEN, STAND_AT_BOOK, 13.2, 14.4, heading(RISEN, STAND_AT_BOOK)),
        { t: 14.4, pose: STAND, at: STAND_AT_BOOK, yaw: heading(RISEN, STAND_AT_BOOK) },
        { t: 14.7, pose: STAND, yaw: Math.PI / 2 },
        { t: 14.9, pose: AT_BOOK },
        { t: 15.5, pose: DISC_OUT },
        { t: 15.9, pose: DISC_UP },
        { t: 16.1, pose: DISC_UP, yaw: Math.PI / 2 },
        { t: 16.3, pose: STAND, yaw: -0.21 },
        ...walk(STAND_AT_BOOK, AT_CHOI, 16.3, 17.6, -0.21),
        { t: 17.6, pose: HAND_OUT, at: AT_CHOI, yaw: Math.PI / 2 },
        { t: 18.2, pose: HAND_OUT },
        { t: 18.6, pose: STAND, yaw: heading(AT_CHOI, PASS) },
        ...walk(AT_CHOI, PASS, 18.6, 19.7, heading(AT_CHOI, PASS)),
        {
          t: 19.7,
          pose: sampleClip(WALK, 19.7 * 1.6),
          at: PASS,
          yaw: heading(PASS, RISEN),
          ease: 'linear',
        },
        ...walk(PASS, RISEN, 19.7, 20.3, heading(PASS, RISEN)),
        { t: 20.4, pose: STAND, at: RISEN, yaw: NEO_YAW },
        { t: 21.0, pose: SIT, at: SEAT },
        // Down onto his elbows first, then out across the desk, so the arms never swing wide.
        { t: SLEEPS_AGAIN, pose: READING, look: NEO_ASLEEP },
        { t: 22.1, pose: SETTLING },
        { t: 22.9, pose: ASLEEP_IN },
        { t: 24, pose: ASLEEP },
      ],
      {
        // Seated, his legs are under the desk and behind the return to his right: both are
        // printed again over his legs, before his body and arms, which lie on top.
        between: (kit, t) => {
          if (t < 13.1 || t > 20.6) deskFront(kit);
          rightReturn(kit);
        },
        before: (kit, t, s) => {
          // Seated, the seat is under him; standing, the whole chair goes behind him unless
          // it stands nearer the viewer than he does.
          const [cx, cy] = chairAt(t);
          if (seatedAt(t)) officeChair(kit, cx, cy, CHAIR);
          else if (cx + cy < s.at[0] + s.at[1]) {
            officeChair(kit, cx, cy, CHAIR);
            officeChairBack(kit, cx, cy, NEO_YAW, CHAIR);
          }
          // His head and arms lie on the laminate, so they shade it.
          if (t > 9.6 && t < 22.5) return;
          const { iso } = kit;
          for (const [x, y, rx, ry] of [
            [HEAD[0] + 0.02, HEAD[1], 0.13, 0.15],
            [1.69, 0.48, 0.06, 0.2],
            [1.22, KEYS.y1 + 0.07, 0.2, 0.05],
          ] as const)
            kit.face(
              Array.from({ length: 16 }, (_, k) => {
                const a = (k / 16) * Math.PI * 2;
                return iso.pv([x + Math.cos(a) * rx, y + Math.sin(a) * ry, DESK_Z + 0.002]);
              }),
              { black: 0.5, green: 0.2 },
              { outline: 0 },
            );
        },
        after: (kit, t, s) => {
          const [cx, cy] = chairAt(t);
          if (seatedAt(t)) officeChairBack(kit, cx, cy, NEO_YAW, CHAIR);
          else if (cx + cy >= s.at[0] + s.at[1]) {
            officeChair(kit, cx, cy, CHAIR);
            officeChairBack(kit, cx, cy, NEO_YAW, CHAIR);
            // Pushed aside, the chair stands partly behind the return, which must cover it again.
            rightReturn(kit);
          }
          const { iso } = kit;
          const J = placed(kit, s).sk.J;
          const world = (j: V3): V3 => [s.at[0] + j[0], s.at[1] + j[1], s.at[2] + j[2]];
          const worn = t < WAKES - 0.1 || t > SLEEPS_AGAIN;
          // The cable from the deck to his ears, or to the headphones left on the desk.
          const to: V3 = worn
            ? world(J.head)
            : [HEADPHONES_ON_DESK[0] + 0.1, HEADPHONES_ON_DESK[1], DESK_Z + 0.01];
          const span = 9;
          const pts = Array.from({ length: span + 1 }, (_, i) => {
            const u = i / span;
            const sag = Math.sin(u * Math.PI) * (worn ? 0.08 : 0.02);
            return iso.pv([
              JACK[0] + (to[0] - JACK[0]) * u,
              JACK[1] + (to[1] - JACK[1]) * u,
              Math.max(DESK_Z + 0.004, JACK[2] + (to[2] - JACK[2]) * u - sag),
            ]);
          });
          kit.line(pts, 0.3, { amp: 0.05, taper: 0 });
          if (!worn) headphones(kit, HEADPHONES_ON_DESK);
          // The floppy, in his fingers from the book to Choi's hand.
          if (t >= 15.6 && t < 18.2) floppy(kit, iso.pv(world(J[`${DISC_HAND}Tip`])));
        },
      },
    ),
    // Headlights from the street slide through the blinds across the wall and the bed.
    {
      fps: 8,
      period: SWEEP,
      draw(kit, t) {
        const { iso, print } = kit;
        const u = t / SWEEP;
        const x = BLINDS.x0 - 0.9 + u * 3.2;
        const back = (xx: number, z: number): Pt => iso.p(xx, 0.003, z);
        for (let i = 0; i < 9; i++) {
          const z = BLINDS.z1 - 0.06 - i * 0.115;
          const a = Math.max(0, 1 - Math.abs(x - (BLINDS.x0 + BLINDS.x1) / 2) / 1.8);
          if (a < 0.1) continue;
          const lo = back(x, z);
          const hi = back(x + 0.22 * a + 0.1, z + 0.045);
          const tone = Math.min(0.5, a * 0.6);
          print.erase(polyPath([lo, hi, [hi[0], hi[1] + 1.2], [lo[0], lo[1] + 1.2]]));
          print.fill(polyPath([lo, hi, [hi[0], hi[1] + 1.2], [lo[0], lo[1] + 1.2]]), {
            green: tone,
            blue: tone * 0.5,
          });
        }
      },
    },
    // The deck playing: the readout's digits counting, the level bars dancing, notes drifting up.
    {
      fps: 8,
      period: 4,
      draw(kit, t) {
        const { iso, print } = kit;
        const face = quadMap(
          sideQuad(kit, '+y', DECK.y1 + 0.002, DECK.x0, DECK.x1, DESK_Z, DESK_Z + DECK.h),
        );
        for (let i = 0; i < 6; i++) {
          const h = 0.08 + 0.22 * Math.abs(Math.sin(t * 5 + i * 1.7));
          const a = face(0.09 + i * 0.055, 0.6);
          const b = face(0.12 + i * 0.055, 0.6 - h);
          print.erase(polyPath([a, [b[0], a[1]], b, [a[0], b[1]]]));
          print.fill(polyPath([a, [b[0], a[1]], b, [a[0], b[1]]]), { green: 0.95 });
        }
        for (const cx of [0.64, 0.84]) {
          const c = face(cx, 0.55);
          for (let k = 0; k < 3; k++) {
            const ang = (t / 4) * Math.PI * 4 + (k * Math.PI * 2) / 3;
            kit.line([c, [c[0] + Math.cos(ang) * 2.4, c[1] + Math.sin(ang) * 1.5]], 0.25, {
              amp: 0,
              taper: 0,
            });
          }
        }
        for (let i = 0; i < 3; i++) {
          const v = ((t / 4) * 2 + i / 3) % 1;
          const p = iso.pv([
            (DECK.x0 + DECK.x1) / 2 + Math.sin((v + i) * 4) * 0.05,
            DECK.y1 - 0.05,
            DESK_Z + DECK.h + 0.1 + v * 0.4,
          ]);
          const u = kit.iso.k / 54;
          print.erase(polyPath(ellipsePoints(p[0], p[1], 2.4 * u, 1.8 * u, 8)));
          print.fill(polyPath(ellipsePoints(p[0], p[1], 1.5 * u, 1 * u, 8, -0.4)), {
            black: 0.9 * (1 - v * 0.6),
          });
          kit.line(
            [
              [p[0] + 1.4 * u, p[1]],
              [p[0] + 1.4 * u, p[1] - 4.5 * u],
              [p[0] + 3 * u, p[1] - 3.2 * u],
            ],
            0.3,
            { amp: 0, taper: 0 },
          );
        }
      },
    },
    // Steam off the mug, the router's lamp blinking.
    {
      fps: 8,
      period: 4,
      draw(kit, t) {
        const { iso, print } = kit;
        for (let i = 0; i < 3; i++) {
          const v = ((t / 4) * 2 + i / 3) % 1;
          const p = iso.p(0.62 + Math.sin((v + i) * 5) * 0.015, 1.52, DESK_Z + 0.1 + v * 0.22);
          print.fill(polyPath(ellipsePoints(p[0], p[1], 1.1 - v * 0.5, 0.7, 8)), {
            black: 0.12 * (1 - v),
          });
        }
        if (Math.floor(t * 2) % 2 === 0) {
          const led = iso.p(ROUTER[0] + 0.05, ROUTER[1] + 0.2, DESK_Z + 0.03);
          print.erase(polyPath(ellipsePoints(led[0], led[1], 1.6, 1.1, 8)));
          print.fill(polyPath(ellipsePoints(led[0], led[1], 0.9, 0.6, 8)), { red: 1 });
        }
      },
    },
  ],
};

/** Jewel cases stacked a little out of true. */
function discCases(kit: SceneKit, x: number, y: number, z: number, n: number): void {
  const r = kit.fixed;
  for (let i = 0; i < n; i++) {
    const dx = (r() - 0.5) * 0.02;
    const dy = (r() - 0.5) * 0.02;
    kit.box(
      x + dx,
      y + dy,
      z + i * 0.011,
      x + dx + 0.125,
      y + dy + 0.14,
      z + (i + 1) * 0.011,
      i % 2 ? { blue: 0.22 } : { blue: 0.1, black: 0.1 },
      { outline: 0.25 },
    );
  }
}

/** A cereal bowl with a spoon standing in it. */
function cerealBowl(kit: SceneKit, x: number, y: number): void {
  const { iso } = kit;
  const p = iso.p(x, y, DESK_Z + 0.045);
  const u = iso.k / 58;
  kit.face(ellipsePoints(p[0], p[1], 5 * u, 2.6 * u, 18), { red: 0.2 }, { outline: 0.4 });
  kit.face(
    ellipsePoints(p[0], p[1] - 0.4 * u, 3.8 * u, 1.8 * u, 14),
    { red: 0.5, green: 0.4 },
    { outline: 0.2 },
  );
  kit.line([iso.p(x + 0.01, y, DESK_Z + 0.05), iso.p(x + 0.07, y + 0.03, DESK_Z + 0.12)], 0.55, {
    amp: 0,
  });
}

/** The edge of the back desk in front of his knees. */
function deskFront(kit: SceneKit): void {
  kit.face(
    kit.iso.wallX(DESK_EDGE, 1.05, 2.3, DESK_Z - 0.04, DESK_Z),
    { ...DESK, black: 0.55 },
    { outline: 0.9 },
  );
}

/**
 * The short return to his right on its drawers, with a column of tape cases, one lying open, a bowl and a
 * magazine. Drawn without the room's random stream so it prints the same when repeated over him.
 */
function rightReturn(kit: SceneKit): void {
  const d = RIGHT_DESK;
  // It stands on a pedestal of drawers rather than legs, so nothing beside the chair reads as one of its own.
  kit.box(d.x0 + 0.02, d.y0, 0, d.x1 - 0.02, d.y1 - 0.03, DESK_Z - 0.04, {
    top: DESK,
    left: { ...DESK, black: 0.45 },
    right: { ...DESK, black: 0.6 },
  });
  const front = quadMap(
    sideQuad(kit, '+y', d.y1 - 0.03, d.x0 + 0.02, d.x1 - 0.02, 0.04, DESK_Z - 0.06),
  );
  for (const [v0, v1] of [
    [0.04, 0.3],
    [0.36, 0.62],
    [0.68, 0.96],
  ] as const) {
    kit.face(
      [front(0.08, v1), front(0.92, v1), front(0.92, v0), front(0.08, v0)],
      { ...DESK, black: 0.4 },
      {
        outline: 0.4,
      },
    );
    kit.line([front(0.4, v0 + 0.08), front(0.6, v0 + 0.08)], 0.5, { amp: 0, taper: 0 });
  }
  kit.box(d.x0, d.y0, DESK_Z - 0.04, d.x1, d.y1, DESK_Z, {
    top: DESK,
    left: { ...DESK, black: 0.55 },
    right: { ...DESK, black: 0.7 },
  });
  for (let i = 0; i < 8; i++) {
    const dx = Math.sin(i * 2.3) * 0.006;
    kit.box(
      2.4 + dx,
      1.0,
      DESK_Z + i * 0.018,
      2.51 + dx,
      1.07,
      DESK_Z + (i + 1) * 0.018,
      i % 2 ? { black: 0.5, blue: 0.4 } : { red: 0.45, black: 0.2 },
      { outline: 0.3 },
    );
  }
  kit.box(2.55, 1.03, DESK_Z, 2.66, 1.1, DESK_Z + 0.018, { blue: 0.25 }, { outline: 0.3 });
  cerealBowl(kit, 2.6, 1.3);
  rbox(kit, 2.47, 1.4, DESK_Z, 0.21, 0.28, 0.008, 0.25, { red: 0.55 }, { outline: 0.35 });
}
