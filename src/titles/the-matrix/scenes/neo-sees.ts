import { AIM, LEAP, RUN, STAND } from '@engine/figure/poses';
import { pose, type Pose } from '@engine/figure/skeleton';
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
import { BROWN, JONES, NEO_RED_PILL, SMITH } from '../figures/cast';
import { printGlyph } from '../lib/glyphs';
import { GUARD, HALT, KICK, PUNCH, REEL } from '../lib/moves';
import { whiteRabbit } from '../lib/rabbit';
import { facing, leap, nearer, travel } from '../lib/stage';

const W = 6.8;
const D = 2.6;
const H = 2.8;
const LOOP = 20;

const PANEL: Tones = { red: 0.45, green: 0.45, black: 0.45 };
const PANEL_DARK: Tones = { red: 0.45, green: 0.45, black: 0.6 };
const PLASTER: Tones = { green: 0.45, red: 0.2, black: 0.2 };
const BOARDS: Tones = { red: 0.45, green: 0.35, black: 0.45 };
const RUNNER: Tones = { red: 0.55, green: 0.2, black: 0.3 };

/** Doors down the corridor; the agents come and go by the last. */
const DOORS = [1.25, 3.45, 5.5];
const DOOR_W = 0.9;

// ---- Marks.
const NEO_AT: V3 = [1.55, 1.3, 0];
const SMITH_AT: V3 = [5.75, 1.3, 0];
const BROWN_AT: V3 = [6.2, 0.75, 0];
const JONES_AT: V3 = [6.25, 1.85, 0];
const DOOR_OUT: V3 = [DOORS[2]! + DOOR_W / 2, 0.45, 0];
const DOOR_IN: V3 = [DOORS[2]! + DOOR_W / 2, 0.08, 0];
const TO_AGENTS = facing(NEO_AT, SMITH_AT);
const TO_NEO = facing(SMITH_AT, NEO_AT);

/** The salvo: where each round stops in front of his palm. */
const BULLETS: readonly V3[] = Array.from({ length: 14 }, (_, i) => [
  2.35 + ((i * 37) % 11) / 20,
  0.95 + ((i * 53) % 13) / 18,
  1.05 + ((i * 29) % 17) / 22,
]);
const FIRE = [0.0, 0.7] as const;
const DROP = 4.4;
const PLUCK = 2.9;
const VISION = [5.6, 9.2] as const;
const DIVE = [13.0, 13.7] as const;
const BURST = [13.7, 14.6] as const;

// ---- Poses.
const PLUCKING: Pose = pose({
  ...STAND,
  rSwing: 1.35,
  rOut: 0.2,
  rElbow: 0.5,
  rWrist: 0.3,
  nod: 0.25,
  turn: -0.15,
});
const LOOKING: Pose = pose({
  ...STAND,
  rSwing: 0.9,
  rOut: 0.1,
  rElbow: 1.6,
  rTwist: 0.6,
  nod: 0.35,
});
/** One hand behind his back, the other doing all the blocking. */
const ONE_ARM: Pose = pose({
  ...GUARD,
  lSwing: -0.6,
  lOut: 0.1,
  lElbow: 1.9,
  lTwist: -1.0,
  bend: 0.0,
});
const ONE_BLOCK: Pose = pose({ ...ONE_ARM, rSwing: 1.45, rOut: -0.2, rElbow: 1.4 });
const ONE_KICK: Pose = pose({ ...KICK, lSwing: -0.6, lOut: 0.1, lElbow: 1.9 });
const DIVING: Pose = pose({
  ...LEAP,
  pitch: 1.0,
  lSwing: 2.9,
  rSwing: 2.9,
  lElbow: 0.1,
  rElbow: 0.1,
  lKnee: 0.2,
  rKnee: 0.2,
  lHip: 0.0,
  rHip: 0.0,
});
const DOWN: Pose = pose({ ...REEL, pitch: -1.5, bend: -0.1, nod: 0.35, lKnee: 0.7, rKnee: 0.4 });
/** Smith filled with light, arms flung out, coming apart. */
const BURSTING: Pose = pose({
  ...STAND,
  bend: -0.3,
  nod: -0.4,
  lOut: 1.3,
  rOut: 1.3,
  lElbow: 0.2,
  rElbow: 0.2,
  lSwing: 0.4,
  rSwing: 0.4,
});

const neoBeats: Beat[] = [
  { t: 0, pose: HALT, at: NEO_AT, yaw: TO_AGENTS },
  { t: 0.9, pose: { ...HALT, nod: 0.1 } },
  { t: 2.3, pose: { ...HALT, nod: 0.15, turn: 0.15 } },
  { t: PLUCK, pose: PLUCKING },
  { t: PLUCK + 0.6, pose: LOOKING },
  { t: DROP, pose: LOOKING },
  { t: DROP + 0.6, pose: STAND },
  // He sees the code: head up, taking in the corridor.
  { t: VISION[0] + 0.3, pose: { ...STAND, nod: -0.25, turn: 0.4 } },
  { t: VISION[0] + 1.6, pose: { ...STAND, nod: -0.2, turn: -0.4 } },
  { t: VISION[1], pose: ONE_ARM },
  // Smith comes at him; one arm is enough.
  { t: 10.0, pose: ONE_BLOCK, at: [1.75, 1.3, 0] },
  { t: 10.3, pose: ONE_ARM },
  { t: 10.6, pose: ONE_BLOCK },
  { t: 10.9, pose: ONE_ARM },
  { t: 11.2, pose: ONE_BLOCK },
  { t: 11.5, pose: ONE_KICK },
  { t: 11.9, pose: ONE_ARM },
  { t: 12.6, pose: GUARD },
  ...travel([1.75, 1.3, 0], [3.1, 1.3, 0], 12.6, 13.0, { clip: RUN, rate: 2.6 }),
  ...leap([3.1, 1.3, 0], [4.2, 1.3, 0.25], DIVE[0], DIVE[1], DIVING, TO_AGENTS),
  { t: BURST[0], pose: { ...STAND, bend: 0.2 }, at: [4.3, 1.3, 0] },
  { t: BURST[1] + 0.4, pose: STAND },
  { t: 16.0, pose: STAND, yaw: facing([4.3, 1.3], NEO_AT) },
  ...travel([4.3, 1.3, 0], NEO_AT, 16.2, 18.2),
  { t: 18.6, pose: STAND, at: NEO_AT, yaw: TO_AGENTS },
  { t: 19.5, pose: HALT },
  { t: LOOP, pose: HALT },
];
const SMITH_DOWN: V3 = [4.15, 1.35, 0.12];
const smithBeats: Beat[] = [
  { t: 0, pose: AIM, at: SMITH_AT, yaw: TO_NEO },
  { t: 1.2, pose: AIM },
  { t: 2.0, pose: STAND },
  { t: VISION[1] - 0.6, pose: STAND },
  ...travel(SMITH_AT, [2.55, 1.3, 0], VISION[1] - 0.3, 9.95, { clip: RUN, rate: 2.4 }),
  { t: 10.0, pose: PUNCH, at: [2.55, 1.3, 0], yaw: TO_NEO },
  { t: 10.3, pose: GUARD },
  { t: 10.6, pose: PUNCH },
  { t: 10.9, pose: GUARD },
  { t: 11.2, pose: PUNCH },
  { t: 11.45, pose: GUARD },
  ...leap([2.55, 1.3, 0], SMITH_DOWN, 11.55, 12.1, REEL, TO_NEO),
  { t: 12.2, pose: DOWN, at: SMITH_DOWN },
  { t: 12.6, pose: STAND, at: [4.3, 1.3, 0], yaw: TO_NEO },
  { t: DIVE[1], pose: { ...STAND, bend: -0.15 } },
  { t: BURST[0] + 0.3, pose: BURSTING },
  // Back through the last door in another body, and into line again.
  { t: 17.4, pose: STAND, at: DOOR_IN, yaw: facing(DOOR_IN, DOOR_OUT) },
  ...travel(DOOR_IN, SMITH_AT, 17.5, 18.8, { yaw: facing(DOOR_IN, SMITH_AT) }),
  { t: 19.1, pose: STAND, at: SMITH_AT, yaw: TO_NEO },
  { t: 19.7, pose: AIM },
  { t: LOOP, pose: AIM },
];
const smithSeen = (t: number) => t < BURST[1] || t > 17.3;
/** Brown and Jones: firing, watching, then away through the door when Smith goes. */
function partner(home: V3, wait: number, back: number): Beat[] {
  return [
    { t: 0, pose: AIM, at: home, yaw: facing(home, NEO_AT) },
    { t: 1.3, pose: AIM },
    { t: 2.1, pose: STAND },
    { t: BURST[1] + wait, pose: STAND, yaw: facing(home, DOOR_OUT) },
    ...travel(home, DOOR_OUT, BURST[1] + wait + 0.2, BURST[1] + wait + 1.2, {
      clip: RUN,
      rate: 2.2,
    }),
    ...travel(DOOR_OUT, DOOR_IN, BURST[1] + wait + 1.2, BURST[1] + wait + 1.5),
    { t: back, pose: STAND, at: DOOR_IN, yaw: facing(DOOR_IN, home) },
    ...travel(DOOR_IN, home, back + 0.1, back + 1.3),
    { t: back + 1.5, pose: STAND, at: home, yaw: facing(home, NEO_AT) },
    { t: 19.7, pose: AIM },
    { t: LOOP, pose: AIM },
  ];
}
const brownBeats = partner(BROWN_AT, 0.2, 17.8);
const jonesBeats = partner(JONES_AT, 0.5, 18.1);
const brownSeen = (t: number) => t < BURST[1] + 1.65 || t > 17.75;
const jonesSeen = (t: number) => t < BURST[1] + 1.95 || t > 18.05;
const tracks = {
  neo: perform(NEO_RED_PILL, neoBeats, LOOP),
  smith: perform(SMITH, smithBeats, LOOP),
  brown: perform(BROWN, brownBeats, LOOP),
  jones: perform(JONES, jonesBeats, LOOP),
};
const shown = {
  smith: (t: number) => (smithSeen(t) ? tracks.smith(t) : null),
  brown: (t: number) => (brownSeen(t) ? tracks.brown(t) : null),
  jones: (t: number) => (jonesSeen(t) ? tracks.jones(t) : null),
  neo: (t: number) => tracks.neo(t),
};

/** An agent's pistol, and its flash while the salvo goes. */
function gun(kit: SceneKit, s: ActorState, t: number): void {
  const J = placed(kit, s).sk.J;
  const w = J.rWr;
  const tip = J.rTip;
  const d: V3 = [tip[0] - w[0], tip[1] - w[1], tip[2] - w[2]];
  const n = Math.hypot(...d) || 1;
  const g = (k: number): V3 => [
    s.at[0] + tip[0] + (d[0] / n) * k,
    s.at[1] + tip[1] + (d[1] / n) * k,
    s.at[2] + tip[2] + (d[2] / n) * k,
  ];
  kit.line([kit.iso.p(...g(-0.05)), kit.iso.p(...g(0.12))], 1.4, {
    amp: 0,
    taper: 0,
    ink: 'black',
  });
  if (t < FIRE[0] || t > FIRE[1] + 0.3 || Math.floor(t * 14) % 2) return;
  const [fx, fy] = kit.iso.p(...g(0.18));
  kit.print.erase(polyPath(ellipsePoints(fx, fy, 3.2, 2.2, 10)));
  kit.print.fill(polyPath(ellipsePoints(fx, fy, 1.6, 1.1, 8)), { red: 0.6, green: 0.3 });
}

/** A round in flight or held: a tapered slug pointing back down the corridor. */
function bullet(kit: SceneKit, at: V3, rings: number): void {
  const { iso, print } = kit;
  const a = iso.p(at[0] - 0.05, at[1], at[2]);
  const b = iso.p(at[0] + 0.03, at[1], at[2]);
  kit.face(
    [
      [a[0], a[1]],
      [b[0], b[1] - 0.55],
      [b[0] + 0.4, b[1]],
      [b[0], b[1] + 0.55],
    ],
    { black: 0.7, red: 0.3 },
    { outline: 0.2 },
  );
  // The ripple of stopped air round each one, in stepped rings.
  for (let r = 0; r < rings; r++) {
    const ring = iso.circle([at[0] + 0.04 + r * 0.05, at[1], at[2]], 0.05 + r * 0.045, 'yz', 16);
    kit.line([...ring, ring[0]!], 0.25, { amp: 0.05, taper: 0, ink: 'blue' });
  }
  void print;
}

/** A column of code on a wall plane, falling. */
function codeColumn(
  kit: SceneKit,
  map: (a: number, z: number) => Pt,
  a: number,
  t: number,
  seed: number,
): void {
  const fall = (t * (0.9 + (seed % 5) * 0.2) + seed * 0.37) % 1.6;
  for (let k = 0; k < 9; k++) {
    const z = H - 0.1 - fall * 1.6 - k * 0.17;
    if (z < 0.05 || z > H - 0.05) continue;
    printGlyph(
      kit.print,
      seed * 13 + k + Math.floor(t * 6),
      (u, v) => map(a + u * 0.09, z + 0.08 - v * 0.14),
      {
        w: 0.4,
        halo: k > 0,
        strokeSeed: seed + k,
      },
    );
  }
}

/**
 * The corridor of the Heart O' the City hotel: panelled walls gone dark, doors down one side,
 * ducts and pipes along the ceiling line. The agents empty their guns and Neo, risen, lifts one
 * palm and the salvo stops in the air; he plucks a round, lets the rest fall, and sees the
 * corridor as code. He fights Smith with one hand behind his back, dives into him, and Smith
 * bursts apart in light; the other two run, and come back through the door in line again. The
 * rabbit is scratched into the panelling at the end of the hall.
 */
export const neoSees: SceneDef = {
  id: 'neo-sees',
  room: { w: W, d: D, h: H },
  k: 48,
  seed: 2101,
  loop: LOOP,
  poster: 2.4,
  draw(kit) {
    const { iso, print } = kit;
    const t = 0.16;
    kit.face([iso.p(-t, D, -0.4), iso.p(W, D, -0.4), iso.p(W, D, 0), iso.p(-t, D, 0)], PANEL);
    kit.face([iso.p(W, -t, -0.4), iso.p(W, D, -0.4), iso.p(W, D, 0), iso.p(W, -t, 0)], PANEL_DARK);
    // ---- Floor: bare boards and a worn runner down the middle.
    kit.face(iso.floor(0, 0, W, D), BOARDS);
    for (let y = 0.18; y < D; y += 0.18)
      kit.line([iso.p(0, y, 0.002), iso.p(W, y, 0.002)], 0.25, { amp: 0.05, taper: 0 });
    kit.face(iso.floor(0.1, 0.85, W, 1.8, 0.003), RUNNER, { outline: 0.4 });
    for (let x = 0.4; x < W; x += 0.55)
      kit.line([iso.p(x, 0.9, 0.004), iso.p(x + 0.1, 1.75, 0.004)], 0.2, {
        amp: 0.1,
        ink: 'black',
      });
    // ---- Back wall: dark panelling to the dado, stained plaster above, the doors.
    kit.face(iso.wallX(0, 0, W, 0, H), PLASTER);
    kit.face(
      [iso.p(0, 0.002, 0), iso.p(W, 0.002, 0), iso.p(W, 0.002, 1.0), iso.p(0, 0.002, 1.0)],
      PANEL,
      {
        outline: 0.4,
      },
    );
    for (let x = 0.3; x < W; x += 0.45)
      kit.face(
        [
          iso.p(x, 0.003, 0.15),
          iso.p(x + 0.35, 0.003, 0.15),
          iso.p(x + 0.35, 0.003, 0.85),
          iso.p(x, 0.003, 0.85),
        ],
        PANEL_DARK,
        { outline: 0.3 },
      );
    kit.face(
      [iso.p(0, 0.003, 1.0), iso.p(W, 0.003, 1.0), iso.p(W, 0.003, 1.08), iso.p(0, 0.003, 1.08)],
      PANEL_DARK,
      { outline: 0.3 },
    );
    // Water stains down the plaster.
    for (let k = 0; k < 9; k++) {
      const x = 0.4 + k * 0.72;
      print.ink(
        polyPath(
          ellipsePoints(
            ...iso.p(x, 0.003, 2.0 - (k % 3) * 0.2),
            6 + (k % 4) * 2,
            10 + (k % 3) * 3,
            12,
          ),
        ),
        'black',
        0.18,
      );
    }
    for (const [i, x0] of DOORS.entries()) {
      kit.face(
        [
          iso.p(x0 - 0.08, 0.004, 0),
          iso.p(x0 + DOOR_W + 0.08, 0.004, 0),
          iso.p(x0 + DOOR_W + 0.08, 0.004, 2.2),
          iso.p(x0 - 0.08, 0.004, 2.2),
        ],
        PANEL_DARK,
        { outline: 0.5 },
      );
      kit.face(
        [
          iso.p(x0, 0.005, 0),
          iso.p(x0 + DOOR_W, 0.005, 0),
          iso.p(x0 + DOOR_W, 0.005, 2.1),
          iso.p(x0, 0.005, 2.1),
        ],
        { red: 0.5, green: 0.38, black: 0.5 },
        { outline: 0.5 },
      );
      for (const z of [0.25, 1.2])
        kit.face(
          [
            iso.p(x0 + 0.12, 0.006, z),
            iso.p(x0 + DOOR_W - 0.12, 0.006, z),
            iso.p(x0 + DOOR_W - 0.12, 0.006, z + 0.75),
            iso.p(x0 + 0.12, 0.006, z + 0.75),
          ],
          PANEL_DARK,
          { outline: 0.3 },
        );
      const [kx, ky] = iso.p(x0 + DOOR_W - 0.12, 0.006, 1.0);
      kit.face(ellipsePoints(kx, ky, 0.8, 0.8, 8), { red: 0.4, green: 0.4 }, { outline: 0.2 });
      // The brass room numbers: 301, 303, 305.
      for (let d = 0; d < 3; d++) {
        const [nx, ny] = iso.p(x0 + 0.33 + d * 0.09, 0.006, 1.75);
        kit.line(
          [
            [nx, ny - 1.2],
            [nx + (d === 1 ? 0 : 0.3), ny + 1.2],
          ],
          0.35,
          { amp: 0, taper: 0, ink: d === 2 && i === 1 ? 'red' : 'black' },
        );
      }
      // A sconce between the doors, its light on the plaster.
      const sx = x0 + DOOR_W + 0.55;
      if (sx < W - 0.2) {
        kit.box(
          sx - 0.06,
          0,
          1.7,
          sx + 0.06,
          0.08,
          1.85,
          { red: 0.4, green: 0.35, black: 0.2 },
          { outline: 0.3 },
        );
        steppedLight(
          print,
          2,
          (j) => ellipsePoints(...iso.p(sx, 0.004, 1.95), 13 - j * 5, 18 - j * 7, 16),
          (j, n) => lightTones(PLASTER, { green: 0.2, red: 0.05 }, (j + 1) / n),
          { knockout: true, seed: kit.seed() },
        );
      }
    }
    // Ducting and pipes along the ceiling line, as the corridor was dressed.
    for (let x = 0.05; x < W; x += 0.12)
      kit.face(
        ellipsePoints(...iso.p(x, 0.22, 2.6), 3.6, 4.2, 12),
        { black: 0.4, blue: 0.2 },
        { outline: 0.25 },
      );
    for (const [z, y] of [
      [2.35, 0.08],
      [2.42, 0.12],
    ] as const)
      kit.box(0, y, z, W, y + 0.05, z + 0.05, { black: 0.5, red: 0.2 }, { outline: 0.3 });
    // ---- The end wall: panelling, a dirty window, and the rabbit scratched in.
    kit.face(iso.wallY(0, 0, D, 0, H), { ...PLASTER, black: 0.3 });
    kit.face(
      [iso.p(0.002, 0, 0), iso.p(0.002, D, 0), iso.p(0.002, D, 1.0), iso.p(0.002, 0, 1.0)],
      PANEL_DARK,
      { outline: 0.4 },
    );
    kit.face(
      [
        iso.p(0.003, 0.7, 1.25),
        iso.p(0.003, 1.9, 1.25),
        iso.p(0.003, 1.9, 2.35),
        iso.p(0.003, 0.7, 2.35),
      ],
      { green: 0.15, black: 0.05 },
      { outline: 0.6 },
    );
    kit.line([iso.p(0.004, 1.3, 1.25), iso.p(0.004, 1.3, 2.35)], 0.5, { amp: 0, taper: 0 });
    kit.line([iso.p(0.004, 0.7, 1.8), iso.p(0.004, 1.9, 1.8)], 0.5, { amp: 0, taper: 0 });
    const [rx, ry] = iso.p(0.004, 1.95, 0.75);
    whiteRabbit(print, rx - 2.5, ry - 2, 3.4, { seed: 31, outline: 0.2 });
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
    kit.face([iso.p(W, -t, 0), iso.p(W, 0, 0), iso.p(W, 0, H), iso.p(W, -t, H)], PANEL_DARK);
    kit.face([iso.p(-t, D, 0), iso.p(0, D, 0), iso.p(0, D, H), iso.p(-t, D, H)], PANEL);
    // Spent rounds from before, on the runner where they fell.
    for (const [i, b] of BULLETS.entries())
      if (i % 2)
        kit.face(
          ellipsePoints(...iso.p(b[0] - 0.3, b[1] + 0.1, 0.005), 0.9, 0.5, 6),
          { red: 0.4, green: 0.4, black: 0.2 },
          { outline: 0.2 },
        );
  },
  motion: [
    // He sees: the corridor turns to falling code for a few seconds.
    {
      fps: 10,
      draw(kit, t) {
        const on =
          between(t, VISION[0], VISION[0] + 0.4) * (1 - between(t, VISION[1] - 0.4, VISION[1]));
        if (on <= 0) return;
        const { iso, print } = kit;
        const cols = Math.round(26 * on);
        const back = (a: number, z: number) => iso.p(a, 0.01, z);
        const side = (a: number, z: number) => iso.p(0.01, a, z);
        print.clip(polyPath(iso.wallX(0, 0, W, 0, H)), () => {
          print.ink(polyPath(iso.wallX(0, 0, W, 0, H)), 'black', 0.5 * on);
          for (let c = 0; c < cols; c++)
            codeColumn(kit, back, 0.1 + ((c * 0.26) % (W - 0.2)), t, c);
        });
        print.clip(polyPath(iso.wallY(0, 0, D, 0, H)), () => {
          print.ink(polyPath(iso.wallY(0, 0, D, 0, H)), 'black', 0.5 * on);
          for (let c = 0; c < Math.round(cols / 3); c++)
            codeColumn(kit, side, 0.1 + c * 0.28, t, c + 40);
        });
        // On the floor the boards become lines of code too.
        for (let k = 0; k < Math.round(12 * on); k++) {
          const y = 0.2 + k * 0.2;
          for (let j = 0; j < 8; j++)
            printGlyph(
              print,
              k * 31 + j + Math.floor(t * 4),
              (u, v) => iso.p(0.3 + j * 0.8 + u * 0.12, y + v * 0.12, 0.01),
              { w: 0.3, halo: false, strokeSeed: k + j },
            );
        }
      },
    },
    actor(BROWN, brownBeats, {
      visible: brownSeen,
      after: (kit, t, s) => gun(kit, s, t),
      cover: (kit, t, s) => nearer(kit, t, s.at, [shown.smith, shown.jones, shown.neo]),
    }),
    actor(SMITH, smithBeats, {
      visible: smithSeen,
      after: (kit, t, s) => {
        if (t < 2.2 || t > 17) gun(kit, s, t);
        // Light breaking out of him as Neo goes in.
        const u = between(t, BURST[0], BURST[1], 'linear');
        if (u <= 0 || u >= 1) return;
        const { iso, print } = kit;
        const [cx, cy] = iso.p(s.at[0], s.at[1], 1.1);
        for (let k = 0; k < 16; k++) {
          const a = (k / 16) * Math.PI * 2;
          const r0 = 4 + u * 10;
          const r1 = r0 + 8 + u * 22;
          kit.line(
            [
              [cx + Math.cos(a) * r0, cy + Math.sin(a) * r0 * 1.3],
              [cx + Math.cos(a) * r1, cy + Math.sin(a) * r1 * 1.3],
            ],
            0.9,
            { amp: 0, taper: 0.8, ink: 'green' },
          );
        }
        print.erase(polyPath(ellipsePoints(cx, cy, 6 + u * 14, 9 + u * 18, 20)));
      },
      cover: (kit, t, s) => nearer(kit, t, s.at, [shown.brown, shown.jones, shown.neo]),
    }),
    actor(NEO_RED_PILL, neoBeats, {
      visible: (t) => t < DIVE[1] - 0.05 || t > BURST[0] + 0.5,
      cover: (kit, t, s) => nearer(kit, t, s.at, [shown.smith, shown.brown, shown.jones]),
    }),
    actor(JONES, jonesBeats, {
      visible: jonesSeen,
      after: (kit, t, s) => gun(kit, s, t),
      cover: (kit, t, s) => nearer(kit, t, s.at, [shown.smith, shown.brown, shown.neo]),
    }),
    // The salvo: fired, stopped in the air, one plucked, the rest let fall.
    {
      fps: 14,
      draw(kit, t) {
        if (t > DROP + 0.7 || (t > VISION[0] && t < LOOP - 0.8)) return;
        const fly = between(t, FIRE[0], FIRE[1] + 0.3, 'out');
        for (const [i, b] of BULLETS.entries()) {
          if (i === 0 && t > PLUCK) continue;
          const born = FIRE[0] + (i / BULLETS.length) * (FIRE[1] - FIRE[0]);
          const from: V3 = [SMITH_AT[0] - 0.4, 1.3, 1.45];
          const u = t >= LOOP - 0.8 ? 0 : Math.min(1, Math.max(0, (t - born) / 0.6));
          if (u <= 0) continue;
          let at: V3 = [
            from[0] + (b[0] - from[0]) * u,
            from[1] + (b[1] - from[1]) * u,
            from[2] + (b[2] - from[2]) * u,
          ];
          // Held, they turn slowly in place.
          at = [
            at[0],
            at[1] + Math.sin(t * 2 + i) * 0.01 * u,
            at[2] + Math.cos(t * 1.7 + i) * 0.01 * u,
          ];
          const fall = between(t, DROP + (i % 4) * 0.05, DROP + 0.45 + (i % 4) * 0.05, 'in');
          if (fall > 0) at = [at[0] - 0.3 * fall, at[1] + 0.1 * fall, at[2] * (1 - fall) + 0.01];
          bullet(kit, at, u >= 1 && fall === 0 ? 3 : fall > 0 ? 0 : 1);
        }
        void fly;
      },
    },
  ],
};
