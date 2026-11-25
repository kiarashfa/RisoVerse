import { AIM, RUN, STAND } from '@engine/figure/poses';
import { pose, type Pose } from '@engine/figure/skeleton';
import { ellipsePoints, polyPath, type Pt } from '@engine/geom';
import type { Tones } from '@engine/ink/inks';
import type { V3 } from '@engine/iso/iso';
import { lightTones, steppedLight } from '@engine/light/rings';
import { actor, perform, placed, type ActorState, type Beat } from '@engine/motion/timeline';
import type { SceneDef, SceneKit } from '@engine/types';
import { GUARD as GUARD_LOOK, NEO, SWAT, TRINITY_COAT } from '../figures/cast';
import { REEL, TWO_GUNS } from '../lib/moves';
import { whiteRabbit } from '../lib/rabbit';
import { facing, nearer, travel } from '../lib/stage';

const W = 6.4;
const D = 4.6;
const H = 3.4;
const LOOP = 22;

const GRANITE: Tones = { green: 0.45, black: 0.42, blue: 0.12 };
const GRANITE_LIT: Tones = { green: 0.38, black: 0.3, blue: 0.1 };
const GRANITE_DARK: Tones = { green: 0.45, black: 0.58, blue: 0.15 };
const MARBLE: Tones = { green: 0.2, black: 0.12 };
const STEEL: Tones = { black: 0.3, blue: 0.2, green: 0.1 };

/**
 * Square granite pillars standing between the two sides, the fire crossing the hall from
 * the right of the page to the left: two shield Neo and Trinity, two the tactical team.
 */
const PILLARS: readonly (readonly [number, number])[] = [
  [2.8, 2.0],
  [4.0, 3.2],
  [3.4, 0.95],
  [4.85, 2.55],
];
const PS = 0.3;
/** The near pillars are cut away at this height, as a dollhouse cuts its near walls. */
const CUT = 1.3;
const topOf = (i: number) => (PILLARS[i]![0] + PILLARS[i]![1] > 6 ? CUT : H);

// ---- Cover marks: Neo and Trinity to the left of the page, the team to the right.
const ACROSS = (p: readonly number[], k: number): V3 => [p[0]! - k, p[1]! + k, 0];
const NEO_COVER = ACROSS(PILLARS[0]!, 0.42);
const NEO_OUT: V3 = [NEO_COVER[0] - 0.05, NEO_COVER[1] + 0.5, 0];
const NEO_LAND: V3 = [NEO_OUT[0] + 0.55, NEO_OUT[1] + 0.55, 0];
const TRIN_COVER = ACROSS(PILLARS[1]!, 0.42);
const TRIN_OUT: V3 = [TRIN_COVER[0] + 0.3, TRIN_COVER[1] + 0.3, 0];
const S1 = ACROSS(PILLARS[2]!, -0.42);
const S1_OUT: V3 = [S1[0] + 0.32, S1[1] + 0.32, 0];
const S2 = ACROSS(PILLARS[3]!, -0.42);
const S2_OUT: V3 = [S2[0] + 0.32, S2[1] + 0.32, 0];
const S3_IN: V3 = [6.3, 0.35, 0];
const S3_AT: V3 = [5.75, 1.35, 0];
/** Facing the far side of the fight, and back the other way. */
const TO_SOLDIERS = facing([0, 0], [1, -1]);
const TO_HEROES = facing([0, 0], [-1, 1]);

/** A burst of fire: when, from whom, at which pillar face and height. */
interface Shot {
  t: number;
  pillar: number;
  side: 'l' | 'r' | 'f';
  z: number;
}
/** Hits on the pillars, both ways; each throws chips and dust. */
const HITS: Shot[] = [
  { t: 1.2, pillar: 2, side: 'f', z: 1.4 },
  { t: 1.5, pillar: 2, side: 'f', z: 1.1 },
  { t: 2.4, pillar: 0, side: 'r', z: 1.6 },
  { t: 2.7, pillar: 0, side: 'r', z: 1.0 },
  { t: 3.3, pillar: 1, side: 'r', z: 1.3 },
  { t: 5.2, pillar: 0, side: 'r', z: 0.6 },
  { t: 5.6, pillar: 1, side: 'r', z: 1.8 },
  { t: 6.4, pillar: 3, side: 'f', z: 1.5 },
  { t: 6.9, pillar: 2, side: 'f', z: 1.2 },
  { t: 8.2, pillar: 1, side: 'r', z: 1.0 },
  { t: 8.6, pillar: 1, side: 'r', z: 0.7 },
  { t: 9.8, pillar: 3, side: 'f', z: 1.0 },
  { t: 10.4, pillar: 2, side: 'f', z: 1.7 },
  { t: 11.8, pillar: 0, side: 'r', z: 1.3 },
  { t: 12.2, pillar: 0, side: 'r', z: 1.9 },
  { t: 13.6, pillar: 3, side: 'f', z: 0.8 },
  { t: 14.1, pillar: 2, side: 'f', z: 0.9 },
  { t: 15.5, pillar: 1, side: 'r', z: 1.4 },
  { t: 16.2, pillar: 1, side: 'r', z: 1.6 },
  { t: 17.4, pillar: 3, side: 'f', z: 1.9 },
  { t: 18.0, pillar: 2, side: 'f', z: 0.5 },
  { t: 19.6, pillar: 0, side: 'r', z: 0.8 },
  { t: 20.4, pillar: 3, side: 'f', z: 1.2 },
];

// ---- Poses.
/** Back flat to the pillar, both guns up by the face. */
const COVER: Pose = pose({
  ...STAND,
  bend: -0.05,
  lSwing: 0.4,
  lElbow: 2.3,
  lOut: 0.3,
  rSwing: 0.4,
  rElbow: 2.3,
  rOut: 0.3,
});
const FIRE: Pose = pose({ ...TWO_GUNS, bend: 0.1 });
const FIRE_KICK: Pose = pose({ ...TWO_GUNS, bend: 0.0, lSwing: 1.65, rSwing: 1.62, nod: -0.1 });
/** Arms and legs flung out for the cartwheel, guns still in hand. */
const WHEEL: Pose = pose({
  ...STAND,
  lOut: 1.9,
  rOut: 1.9,
  lHipOut: 0.6,
  rHipOut: 0.6,
  lElbow: 0.1,
  rElbow: 0.1,
  flutter: 0.6,
});
/** A rifle shouldered: the stock at the right shoulder, the left hand forward on the guard. */
const RIFLE: Pose = pose({
  ...AIM,
  lSwing: 1.35,
  lOut: -0.25,
  lElbow: 0.5,
  rSwing: 1.0,
  rOut: 0.35,
  rElbow: 1.7,
  twist: 0.25,
  nod: 0.05,
});
const RIFLE_KNEEL: Pose = pose({
  ...RIFLE,
  dz: -0.42,
  lHip: 1.5,
  lKnee: 1.6,
  rHip: 0.1,
  rKnee: 2.2,
  lAnkle: 0.1,
  rAnkle: 0.6,
});
const RIFLE_DOWN: Pose = pose({
  ...STAND,
  lSwing: 0.7,
  lElbow: 1.0,
  rSwing: 0.3,
  rElbow: 1.4,
  twist: 0.2,
});
/** The guards lie where they fell at the checkpoint. */
const DOWN: Pose = pose({ ...REEL, pitch: -1.5, bend: -0.1, nod: 0.3, lKnee: 0.5, rKnee: 0.25 });
const DOWN_B: Pose = pose({ ...DOWN, pitch: 1.45, bend: 0.2, nod: -0.2, lSwing: 2.2, rSwing: 0.6 });

/** A cartwheel along the floor, sideways to the line of travel, arms out, once over. */
function cartwheel(a: V3, b: V3, t0: number, t1: number, yaw: number): Beat[] {
  const n = 12;
  return Array.from({ length: n + 1 }, (_, i) => {
    const u = i / n;
    return {
      t: t0 + (t1 - t0) * u,
      pose: pose({ ...WHEEL, roll: -u * Math.PI * 2 }),
      at: [
        a[0] + (b[0] - a[0]) * u,
        a[1] + (b[1] - a[1]) * u,
        0.05 + Math.sin(u * Math.PI) * 0.35,
      ] as V3,
      yaw,
      ease: 'linear' as const,
    };
  });
}

const FIRING_NEO = [
  [1.0, 2.6],
  [6.2, 7.6],
  [8.4, 9.6],
  [15.2, 17.0],
] as const;
const FIRING_TRIN = [
  [3.0, 4.4],
  [10.6, 12.2],
  [17.6, 19.0],
] as const;
const FIRING_S = [
  [
    [1.6, 3.4],
    [11.4, 12.8],
    [19.2, 20.8],
  ],
  [
    [5.0, 6.0],
    [13.3, 14.6],
  ],
  [
    [8.0, 10.6],
    [14.0, 16.4],
  ],
] as const;
const firing = (spans: readonly (readonly [number, number])[], t: number) =>
  spans.some(([a, b]) => t >= a && t <= b);

const neoBeats: Beat[] = [
  { t: 0, pose: COVER, at: NEO_COVER, yaw: TO_HEROES },
  { t: 0.7, pose: FIRE, at: NEO_OUT, yaw: TO_SOLDIERS + 0.25 },
  { t: 2.6, pose: FIRE },
  { t: 3.1, pose: COVER, at: NEO_COVER, yaw: TO_HEROES },
  // Out from cover in a cartwheel, guns in both hands, and firing as he lands.
  { t: 4.6, pose: COVER },
  { t: 5.0, pose: STAND, at: NEO_OUT, yaw: TO_SOLDIERS },
  ...cartwheel(NEO_OUT, NEO_LAND, 5.2, 6.0, TO_SOLDIERS + Math.PI / 2),
  { t: 6.2, pose: FIRE, at: NEO_LAND, yaw: TO_SOLDIERS + 0.15 },
  { t: 7.6, pose: FIRE_KICK },
  { t: 8.4, pose: FIRE, yaw: TO_SOLDIERS - 0.1 },
  { t: 9.6, pose: FIRE_KICK },
  { t: 10.2, pose: STAND, yaw: facing(NEO_LAND, NEO_COVER) },
  ...travel(NEO_LAND, NEO_COVER, 10.4, 11.6, { clip: RUN, rate: 2.2 }),
  { t: 11.8, pose: COVER, at: NEO_COVER, yaw: TO_HEROES },
  { t: 14.6, pose: COVER },
  { t: 15.0, pose: FIRE, at: NEO_OUT, yaw: TO_SOLDIERS + 0.2 },
  { t: 17.0, pose: FIRE_KICK },
  { t: 17.5, pose: COVER, at: NEO_COVER, yaw: TO_HEROES },
  { t: LOOP, pose: COVER },
];
const trinBeats: Beat[] = [
  { t: 0, pose: COVER, at: TRIN_COVER, yaw: TO_HEROES + 0.3 },
  { t: 2.7, pose: COVER },
  { t: 3.0, pose: FIRE, at: TRIN_OUT, yaw: TO_SOLDIERS - 0.15 },
  { t: 4.4, pose: FIRE_KICK },
  { t: 4.9, pose: COVER, at: TRIN_COVER, yaw: TO_HEROES + 0.3 },
  { t: 10.3, pose: COVER },
  { t: 10.6, pose: FIRE, at: TRIN_OUT, yaw: TO_SOLDIERS - 0.1 },
  { t: 12.2, pose: FIRE_KICK },
  { t: 12.7, pose: COVER, at: TRIN_COVER, yaw: TO_HEROES + 0.3 },
  { t: 17.3, pose: COVER },
  { t: 17.6, pose: FIRE, at: TRIN_OUT, yaw: TO_SOLDIERS - 0.2 },
  { t: 19.0, pose: FIRE_KICK },
  { t: 19.5, pose: COVER, at: TRIN_COVER, yaw: TO_HEROES + 0.3 },
  { t: LOOP, pose: COVER },
];
/** A soldier ducking out from a pillar to fire and back in, on his spans. */
function soldierBeats(home: V3, out: V3, spans: readonly (readonly [number, number])[]): Beat[] {
  const beats: Beat[] = [{ t: 0, pose: RIFLE_DOWN, at: home, yaw: TO_HEROES + 0.7 }];
  for (const [a, b] of spans)
    beats.push(
      { t: a - 0.4, pose: RIFLE_DOWN, at: home, yaw: TO_HEROES + 0.7 },
      { t: a, pose: RIFLE, at: out, yaw: TO_HEROES },
      { t: b, pose: RIFLE, at: out, yaw: TO_HEROES + 0.1 },
      { t: b + 0.4, pose: RIFLE_DOWN, at: home, yaw: TO_HEROES + 0.7 },
    );
  beats.push({ t: LOOP, pose: RIFLE_DOWN, at: home });
  return beats;
}
const s1Beats = soldierBeats(S1, S1_OUT, FIRING_S[0]);
const s2Beats = soldierBeats(S2, S2_OUT, FIRING_S[1]);
/** The third runs in from the side hall, kneels in the open to fire, and pulls back out. */
const s3Beats: Beat[] = [
  { t: 0, pose: RIFLE_DOWN, at: S3_IN, yaw: facing(S3_IN, S3_AT) },
  { t: 6.4, pose: RIFLE_DOWN },
  ...travel(S3_IN, S3_AT, 6.6, 7.6, { clip: RUN, rate: 2.2, upper: RIFLE_DOWN }),
  { t: 8.0, pose: RIFLE_KNEEL, at: S3_AT, yaw: TO_HEROES - 0.1 },
  { t: 16.4, pose: RIFLE_KNEEL },
  { t: 16.9, pose: RIFLE_DOWN, yaw: facing(S3_AT, S3_IN) },
  ...travel(S3_AT, S3_IN, 17.2, 18.4, { clip: RUN, rate: 2.2, upper: RIFLE_DOWN }),
  { t: 18.6, pose: RIFLE_DOWN, at: S3_IN },
  { t: LOOP, pose: RIFLE_DOWN },
];
const tracks = {
  neo: perform(NEO, neoBeats, LOOP),
  trin: perform(TRINITY_COAT, trinBeats, LOOP),
  s1: perform(SWAT, s1Beats, LOOP),
  s2: perform(SWAT, s2Beats, LOOP),
  s3: perform(SWAT, s3Beats, LOOP),
};
const everyone = Object.values(tracks);
const others = (me: (t: number) => unknown) => everyone.filter((tr) => tr !== me);

/** A granite pillar with its slabs, chipped where it has been hit before. */
function pillar(kit: SceneKit, cx: number, cy: number, i: number): void {
  const { iso } = kit;
  const top = topOf(i);
  kit.box(
    cx - PS,
    cy - PS,
    0,
    cx + PS,
    cy + PS,
    top,
    { top: { black: 1 }, left: GRANITE_LIT, right: GRANITE_DARK },
    { outline: 0.6 },
  );
  // A plinth and the joints between the slabs.
  kit.box(cx - PS - 0.03, cy - PS - 0.03, 0, cx + PS + 0.03, cy + PS + 0.03, 0.12, GRANITE_DARK, {
    outline: 0.5,
  });
  for (const z of [1.1, 2.2].filter((z) => z < top)) {
    kit.line([iso.p(cx - PS, cy + PS + 0.001, z), iso.p(cx + PS, cy + PS + 0.001, z)], 0.3, {
      amp: 0,
      taper: 0,
    });
    kit.line([iso.p(cx + PS + 0.001, cy - PS, z), iso.p(cx + PS + 0.001, cy + PS, z)], 0.3, {
      amp: 0,
      taper: 0,
    });
  }
  // Veins in the stone.
  for (let k = 0; k < 4; k++) {
    const z0 = 0.2 + (((i * 7 + k * 13) % 23) / 23) * (top - 0.6);
    kit.line(
      [
        iso.p(cx - PS + 0.05, cy + PS + 0.002, z0),
        iso.p(cx + 0.1, cy + PS + 0.002, z0 + 0.25),
        iso.p(cx + PS - 0.05, cy + PS + 0.002, z0 + 0.1),
      ],
      0.18,
      { amp: 0.15, taper: 0.5, ink: 'green' },
    );
  }
  // Old hits: bites out of the corners showing the pale core.
  for (let k = 0; k < 3; k++) {
    const z = 0.4 + (((i * 11 + k * 17) % 15) / 15) * (top - 0.6);
    const [hx, hy] = iso.p(cx + PS, cy + PS - 0.05 - k * 0.12, z);
    kit.face(
      [
        [hx - 1.6, hy - 1],
        [hx + 0.4, hy - 2.2],
        [hx + 1.4, hy + 0.6],
        [hx - 0.6, hy + 1.6],
      ],
      { green: 0.1, black: 0.06 },
      { outline: 0.25 },
    );
  }
}

/** Every pillar standing nearer than someone and across them on the page, printed whole again. */
function pillarsOver(kit: SceneKit, at: V3): void {
  for (const [i, [cx, cy]] of PILLARS.entries())
    if (cx + cy > at[0] + at[1] + 0.2 && Math.abs(cx - cy - (at[0] - at[1])) < 1.3)
      pillar(kit, cx, cy, i);
}

/** Where a hit lands, in the room. */
function hitPoint(h: Shot): V3 {
  const [cx, cy] = PILLARS[h.pillar]!;
  h = { ...h, z: Math.min(h.z, topOf(h.pillar) - 0.15) };
  if (h.side === 'l') return [cx - PS, cy + PS - 0.1, h.z];
  if (h.side === 'r') return [cx + PS, cy + 0.05, h.z];
  return [cx + 0.05, cy + PS, h.z];
}

/** Chips and dust flying off a pillar for half a second after a hit. */
function burst(kit: SceneKit, at: V3, u: number, seed: number): void {
  const { iso, print } = kit;
  for (let i = 0; i < 9; i++) {
    const a = seed * 1.7 + i * 0.7;
    const r = u * (0.25 + (i % 3) * 0.12);
    const p = iso.p(
      at[0] + Math.cos(a) * r,
      at[1] + Math.sin(a) * r,
      at[2] + Math.sin(a * 1.3) * r * 0.6 - u * u * 0.4,
    );
    kit.face(
      [
        [p[0] - 0.8, p[1] - 0.5],
        [p[0] + 0.6, p[1] - 0.8],
        [p[0] + 0.7, p[1] + 0.6],
      ],
      i % 2 ? GRANITE : { green: 0.15, black: 0.05 },
      { outline: 0.2 },
    );
  }
  // Pale stone dust in a widening puff.
  const c = iso.p(at[0], at[1], at[2]);
  const rr = 2 + u * 10;
  print.ink(polyPath(ellipsePoints(c[0], c[1], rr, rr * 0.7, 14)), 'green', 0.18 * (1 - u));
  print.erase(polyPath(ellipsePoints(c[0], c[1] - 0.5, rr * 0.5, rr * 0.35, 12)));
}

/** A handgun at the end of a hand, and its flash when it fires. */
function pistol(
  kit: SceneKit,
  s: ActorState,
  side: 'l' | 'r',
  flash: boolean,
  t: number,
  long = 0.14,
): void {
  const J = placed(kit, s).sk.J;
  const w = J[`${side}Wr`];
  const tip = J[`${side}Tip`];
  const d: V3 = [tip[0] - w[0], tip[1] - w[1], tip[2] - w[2]];
  const n = Math.hypot(...d) || 1;
  const g = (k: number): V3 => [
    s.at[0] + tip[0] + (d[0] / n) * k,
    s.at[1] + tip[1] + (d[1] / n) * k,
    s.at[2] + tip[2] + (d[2] / n) * k,
  ];
  const a = kit.iso.p(...g(-0.05));
  const b = kit.iso.p(...g(long));
  kit.line([a, b], long > 0.3 ? 1.8 : 1.4, { amp: 0, taper: 0, ink: 'black' });
  if (!flash || Math.floor(t * 12) % 2) return;
  const [fx, fy] = kit.iso.p(...g(long + 0.06));
  const star: Pt[] = Array.from({ length: 10 }, (_, k) => {
    const r = k % 2 ? 1.2 : 3.2;
    const ang = (k / 10) * Math.PI * 2 + t;
    return [fx + Math.cos(ang) * r, fy + Math.sin(ang) * r];
  });
  kit.print.erase(polyPath(star));
  kit.print.fill(
    polyPath(star.map(([x, y]) => [fx + (x - fx) * 0.55, fy + (y - fy) * 0.55] as const)),
    {
      red: 0.7,
      green: 0.3,
    },
  );
}

/** Spent cases arcing out of the guns, a fresh one every few frames while firing. */
function shells(
  kit: SceneKit,
  s: ActorState,
  spans: readonly (readonly [number, number])[],
  t: number,
): void {
  for (const [a, b] of spans) {
    if (t < a || t > b + 0.6) continue;
    for (let k = 0; k < 6; k++) {
      const born = a + k * ((b - a) / 6);
      const u = t - born;
      if (u < 0 || u > 0.55) continue;
      const side = k % 2 ? 1 : -1;
      const p = kit.iso.p(
        s.at[0] + side * 0.15 + u * 0.5 * side,
        s.at[1] + 0.2 + u * 0.3,
        Math.max(0.01, 1.4 + u * 1.6 - 4.9 * u * u),
      );
      kit.face(
        [
          [p[0] - 0.6, p[1] - 0.25],
          [p[0] + 0.6, p[1] - 0.45],
          [p[0] + 0.65, p[1] + 0.2],
          [p[0] - 0.55, p[1] + 0.4],
        ],
        { red: 0.4, green: 0.5 },
        { outline: 0.2 },
      );
    }
  }
}

/**
 * The lobby as shot: grey-green granite on every wall and pillar, a pale veined marble floor,
 * a steel bank of elevators at the back and the guard post at the door, its guards down by the
 * metal detector. Neo and Trinity work from behind the left-hand pillars, Neo cartwheeling into
 * the open with a gun in each hand, while a tactical team fires back from the right; every hit
 * blows chips and dust off the stone and the cases ring on the floor. The rabbit is the white
 * shape on the newspaper the guard dropped.
 */
export const theLobby: SceneDef = {
  id: 'the-lobby',
  room: { w: W, d: D, h: H },
  k: 44,
  seed: 1901,
  loop: LOOP,
  poster: 6.6,
  draw(kit) {
    const { iso, print } = kit;
    const t = 0.16;
    kit.face(
      [iso.p(-t, D, -0.4), iso.p(W, D, -0.4), iso.p(W, D, 0), iso.p(-t, D, 0)],
      GRANITE_DARK,
    );
    kit.face([iso.p(W, -t, -0.4), iso.p(W, D, -0.4), iso.p(W, D, 0), iso.p(W, -t, 0)], {
      ...GRANITE_DARK,
      black: 0.7,
    });
    const floorPts = iso.floor(0, 0, W, D);
    kit.face(floorPts, MARBLE);
    // Marble flags with grey veining.
    for (let x = 0.8; x < W; x += 0.8)
      kit.line([iso.p(x, 0, 0.002), iso.p(x, D, 0.002)], 0.3, { amp: 0, taper: 0 });
    for (let y = 0.8; y < D; y += 0.8)
      kit.line([iso.p(0, y, 0.002), iso.p(W, y, 0.002)], 0.3, { amp: 0, taper: 0 });
    for (let k = 0; k < 26; k++) {
      const x = ((k * 37) % 61) / 10;
      const y = ((k * 23) % 43) / 10;
      kit.line(
        [iso.p(x, y, 0.003), iso.p(x + 0.3, y + 0.15, 0.003), iso.p(x + 0.5, y + 0.05, 0.003)],
        0.15,
        {
          amp: 0.2,
          taper: 0.6,
          ink: 'black',
        },
      );
    }
    // Light from the tall windows across the floor.
    steppedLight(
      print,
      2,
      (i) => [
        iso.p(0, 2.8 + i * 0.3, 0),
        iso.p(0, 4.5 - i * 0.2, 0),
        iso.p(3.6 - i * 0.8, 4.5 - i * 0.2, 0),
        iso.p(3.0 - i * 0.8, 2.8 + i * 0.3, 0),
      ],
      (i, n) => lightTones(MARBLE, { green: 0.06 }, (i + 1) / n),
      { knockout: true, clip: polyPath(floorPts), seed: kit.seed() },
    );
    // ---- Walls: granite slabs, the elevator bank at the back, tall windows on the side.
    kit.face(iso.wallX(0, 0, W, 0, H), GRANITE);
    kit.face(iso.wallY(0, 0, D, 0, H), GRANITE_DARK);
    for (let x = 0.8; x < W; x += 0.8)
      kit.line([iso.p(x, 0.002, 0), iso.p(x, 0.002, H)], 0.3, { amp: 0, taper: 0 });
    for (const z of [1.1, 2.2])
      kit.line([iso.p(0, 0.002, z), iso.p(W, 0.002, z)], 0.3, { amp: 0, taper: 0 });
    for (let i = 0; i < 3; i++) {
      const x0 = 1.6 + i * 1.3;
      kit.face(
        [
          iso.p(x0 - 0.1, 0.003, 0),
          iso.p(x0 + 1.0, 0.003, 0),
          iso.p(x0 + 1.0, 0.003, 2.4),
          iso.p(x0 - 0.1, 0.003, 2.4),
        ],
        GRANITE_DARK,
        { outline: 0.5 },
      );
      kit.face(
        [
          iso.p(x0, 0.004, 0),
          iso.p(x0 + 0.9, 0.004, 0),
          iso.p(x0 + 0.9, 0.004, 2.2),
          iso.p(x0, 0.004, 2.2),
        ],
        STEEL,
        { outline: 0.6 },
      );
      kit.line([iso.p(x0 + 0.45, 0.005, 0), iso.p(x0 + 0.45, 0.005, 2.2)], 0.5, {
        amp: 0,
        taper: 0,
      });
      // The floor indicator over each door, and its lit number.
      kit.face(
        [
          iso.p(x0 + 0.25, 0.005, 2.26),
          iso.p(x0 + 0.65, 0.005, 2.26),
          iso.p(x0 + 0.65, 0.005, 2.36),
          iso.p(x0 + 0.25, 0.005, 2.36),
        ],
        { black: 0.8 },
        { outline: 0.3 },
      );
      const [lx, ly] = iso.p(x0 + 0.3 + i * 0.1, 0.006, 2.31);
      print.fill(polyPath(ellipsePoints(lx, ly, 0.6, 0.5, 6)), { red: 0.9 });
      const [bx, by] = iso.p(x0 + 1.02, 0.005, 1.05);
      kit.face(ellipsePoints(bx, by, 0.8, 0.8, 8), { black: 0.6 }, { outline: 0.2 });
    }
    // Tall frosted windows down the side wall, mullioned, and the door in.
    for (let i = 0; i < 4; i++) {
      const y0 = 0.4 + i * 1.05;
      kit.face(
        [
          iso.p(0.003, y0, 0.4),
          iso.p(0.003, y0 + 0.85, 0.4),
          iso.p(0.003, y0 + 0.85, 3.1),
          iso.p(0.003, y0, 3.1),
        ],
        { green: 0.06, black: 0.02 },
        { outline: 0.6 },
      );
      for (const z of [1.3, 2.2])
        kit.line([iso.p(0.004, y0, z), iso.p(0.004, y0 + 0.85, z)], 0.6, { amp: 0, taper: 0 });
      kit.line([iso.p(0.004, y0 + 0.425, 0.4), iso.p(0.004, y0 + 0.425, 3.1)], 0.4, {
        amp: 0,
        taper: 0,
      });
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
    kit.face([iso.p(W, -t, 0), iso.p(W, 0, 0), iso.p(W, 0, H), iso.p(W, -t, H)], GRANITE_DARK);
    kit.face([iso.p(-t, D, 0), iso.p(0, D, 0), iso.p(0, D, H), iso.p(-t, D, H)], GRANITE_DARK);

    // ---- The guard post by the door: the desk, the x-ray belt, the walk-through detector.
    kit.box(
      0.25,
      0.35,
      0,
      1.05,
      0.95,
      1.05,
      { top: { black: 0.6 }, left: GRANITE_DARK, right: { ...GRANITE_DARK, black: 0.7 } },
      { outline: 0.6 },
    );
    kit.box(0.35, 0.45, 1.05, 0.65, 0.75, 1.32, { black: 0.25, blue: 0.2 }, { outline: 0.4 });
    kit.box(
      0.2,
      1.3,
      0,
      1.3,
      1.7,
      0.8,
      { top: { black: 0.6 }, left: GRANITE_DARK, right: { ...GRANITE_DARK, black: 0.72 } },
      { outline: 0.5 },
    );
    kit.box(0.45, 1.33, 0.8, 1.05, 1.67, 1.25, STEEL, { outline: 0.5 });
    // The detector arch: two posts and a lintel, the lamp strip on the post.
    for (const y of [2.25, 3.05])
      kit.box(1.0, y, 0, 1.12, y + 0.12, 2.1, { black: 0.2, blue: 0.15 }, { outline: 0.5 });
    kit.box(1.0, 2.25, 2.1, 1.12, 3.17, 2.24, { black: 0.25, blue: 0.15 }, { outline: 0.5 });
    for (let k = 0; k < 6; k++) {
      const [lx, ly] = iso.p(1.121, 3.11, 1.9 - k * 0.08);
      print.fill(
        polyPath(ellipsePoints(lx, ly, 0.6, 0.4, 6)),
        k < 2 ? { green: 0.9 } : { red: 0.9 },
      );
    }
    // Debris and chips across the floor from the fight so far.
    for (let k = 0; k < 40; k++) {
      const [cx, cy] = PILLARS[k % 4]!;
      const a = k * 2.3;
      const r = 0.45 + ((k * 13) % 9) / 10;
      const [x, y] = iso.p(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.8, 0.004);
      kit.face(
        [
          [x - 0.7, y],
          [x, y - 0.5],
          [x + 0.8, y + 0.2],
          [x, y + 0.5],
        ],
        k % 3 ? GRANITE : { green: 0.12 },
        { outline: 0.2 },
      );
    }
    // The guard's dropped newspaper, the rabbit on its front page.
    const [nx, ny] = iso.p(2.2, 4.2, 0.005);
    kit.face(
      [
        [nx - 6, ny],
        [nx + 1, ny - 3.5],
        [nx + 7, ny],
        [nx, ny + 3.5],
      ],
      { black: 0.06 },
      { outline: 0.4 },
    );
    for (let k = 0; k < 4; k++)
      kit.line(
        [
          [nx - 3 + k * 1.2, ny - 1.5 + k * 0.6],
          [nx + 1.5 + k * 1.2, ny + 0.7 + k * 0.6],
        ],
        0.3,
        { amp: 0, taper: 0 },
      );
    whiteRabbit(print, nx - 4.6, ny - 1.4, 2.2, { seed: 9, outline: 0.15 });
    for (const [i, [cx, cy]] of PILLARS.entries()) pillar(kit, cx, cy, i);
  },
  motion: [
    // The guards where they fell at the checkpoint.
    actor(GUARD_LOOK, [{ t: 0, pose: DOWN, at: [1.6, 2.6, 0.14], yaw: 0 }], { fps: 0 }),
    actor(GUARD_LOOK, [{ t: 0, pose: DOWN_B, at: [0.6, 3.6, 0.14], yaw: -Math.PI / 2 }], {
      fps: 0,
    }),
    actor(SWAT, s1Beats, {
      after: (kit, t, s) => {
        pistol(kit, s, 'l', firing(FIRING_S[0], t), t, 0.55);
        pillarsOver(kit, s.at);
      },
    }),
    actor(NEO, neoBeats, {
      after: (kit, t, s) => {
        const f = firing(FIRING_NEO, t);
        pistol(kit, s, 'l', f, t);
        pistol(kit, s, 'r', f, t + 0.04);
        shells(kit, s, FIRING_NEO, t);
        pillarsOver(kit, s.at);
      },
      cover: (kit, t, s) => nearer(kit, t, s.at, others(tracks.neo)),
    }),
    actor(SWAT, s3Beats, {
      after: (kit, t, s) => {
        pistol(kit, s, 'l', firing(FIRING_S[2], t) && t > 8, t, 0.55);
        pillarsOver(kit, s.at);
      },
      cover: (kit, t, s) => nearer(kit, t, s.at, others(tracks.s3)),
    }),
    actor(SWAT, s2Beats, {
      after: (kit, t, s) => {
        pistol(kit, s, 'l', firing(FIRING_S[1], t), t, 0.55);
        pillarsOver(kit, s.at);
      },
      cover: (kit, t, s) => nearer(kit, t, s.at, others(tracks.s2)),
    }),
    actor(TRINITY_COAT, trinBeats, {
      after: (kit, t, s) => {
        const f = firing(FIRING_TRIN, t);
        pistol(kit, s, 'l', f, t);
        pistol(kit, s, 'r', f, t + 0.04);
        shells(kit, s, FIRING_TRIN, t);
        pillarsOver(kit, s.at);
      },
      cover: (kit, t, s) => nearer(kit, t, s.at, others(tracks.trin)),
    }),
    // Chips and dust off the stone where the rounds strike.
    {
      fps: 12,
      draw(kit, t) {
        for (const [k, h] of HITS.entries()) {
          const u = (t - h.t) / 0.6;
          if (u > 0 && u < 1) burst(kit, hitPoint(h), u, k);
        }
      },
    },
  ],
};
