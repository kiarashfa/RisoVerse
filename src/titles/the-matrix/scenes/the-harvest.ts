import type { Look } from '@engine/figure/look';
import { add, apply, mix3, pose, solve, type Pose } from '@engine/figure/skeleton';
import { ellipsePoints, polyPath, type Pt } from '@engine/geom';
import type { Tones } from '@engine/ink/inks';
import type { V3 } from '@engine/iso/iso';
import { lightTones, steppedLight } from '@engine/light/rings';
import { strokeOutline } from '@engine/line/stroke';
import { actor, between, placed, type ActorState, type Beat } from '@engine/motion/timeline';
import type { SceneDef, SceneKit } from '@engine/types';
import { NEO_POD } from '../figures/cast';
import { quadMap, sideQuad } from '../lib/props';
import { whiteRabbit } from '../lib/rabbit';
import { mix } from '../lib/stage';

const W = 5.2;
const D = 4.6;
/** The towers run on far above; the room cuts them off in section. */
const H = 3.7;

const SKY: Tones = { blue: 0.55, green: 0.2, black: 0.08 };
const SKY_SIDE: Tones = { blue: 0.62, green: 0.28, black: 0.14 };
const GROUND: Tones = { blue: 0.6, green: 0.35, black: 0.4 };
const TOWER: Tones = { green: 0.75, blue: 0.75, black: 0.35 };
const POD: Tones = { red: 0.6, blue: 0.2, black: 0.05 };
const POD_GLOW: Tones = { red: 0.3 };

/** The front half of a vertical cylinder, as one outline. */
function drum(
  kit: SceneKit,
  c: readonly [number, number],
  r: number,
  z0: number,
  z1: number,
): Pt[] {
  const arc = (z: number) => {
    const out: Pt[] = [];
    for (let i = 0; i <= 20; i++) {
      const a = -Math.PI / 4 + (i / 20) * Math.PI;
      out.push(kit.iso.p(c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, z));
    }
    return out;
  };
  return [...arc(z0), ...arc(z1).reverse()];
}

/** One sealed pod: a glowing pink teardrop with a curled sleeper inside. */
function pod(kit: SceneKit, at: Pt, s: number, sleeper: 'person' | 'rabbit' = 'person') {
  const { print } = kit;
  const tear = (sc: number): Pt[] =>
    Array.from({ length: 22 }, (_, i) => {
      const t = (i / 22) * Math.PI * 2;
      const narrow = 0.55 + 0.45 * Math.max(0, Math.sin(t));
      return [at[0] + Math.cos(t) * s * 0.42 * narrow * sc, at[1] - Math.sin(t) * s * sc] as const;
    });
  kit.face(tear(1), POD, { outline: 0.45, amp: 0.05 });
  steppedLight(
    print,
    2,
    (i) => tear(0.7 - i * 0.25),
    (i) => lightTones(POD, POD_GLOW, (i + 1) / 2),
    {
      knockout: true,
      seed: kit.seed(),
      amp: 0.05,
    },
  );
  if (sleeper === 'rabbit')
    whiteRabbit(print, at[0] - s * 0.3, at[1] - s * 0.35, s * 0.6, { seed: kit.seed() });
  else
    print.fill(polyPath(ellipsePoints(at[0], at[1] + s * 0.1, s * 0.16, s * 0.42, 12, 0.25)), {
      red: 0.5,
      black: 0.45,
    });
  // The pod's ribbed casing.
  kit.line(
    [
      [at[0] - s * 0.3, at[1] - s * 0.7],
      [at[0] + s * 0.3, at[1] - s * 0.7],
    ],
    0.35,
    { amp: 0 },
  );
}

interface Tower {
  c: readonly [number, number];
  r: number;
  top: number;
}

/** A tower of the power plant: a ribbed black column studded with pods on its near side. */
function tower(kit: SceneKit, t: Tower, rabbitAt = -1) {
  const { iso } = kit;
  kit.face(drum(kit, t.c, t.r, 0, t.top), TOWER, { outline: 0.6 });
  for (let z = 0.25; z < t.top; z += 0.18) {
    const ring: Pt[] = [];
    for (let i = 0; i <= 16; i++) {
      const a = -Math.PI / 4 + (i / 16) * Math.PI;
      ring.push(iso.p(t.c[0] + Math.cos(a) * t.r, t.c[1] + Math.sin(a) * t.r, z));
    }
    kit.line(ring, 0.2, { amp: 0.05, taper: 0 });
  }
  kit.face(iso.circle([t.c[0], t.c[1], t.top], t.r, 'xy', 24), { black: 1 }, { outline: 0.5 });
  // Pods spiral up the column; the ones facing us are drawn last, on top.
  const pods: { a: number; z: number; n: number }[] = [];
  let n = 0;
  for (let z = 0.85; z < t.top - 0.5; z += 0.78)
    for (let k = 0; k < 4; k++) {
      const a = -Math.PI / 4 + ((k + ((z * 3) % 1)) / 5) * Math.PI;
      pods.push({ a, z, n: n++ });
    }
  pods.sort((p, q) => Math.sin(p.a + Math.PI / 4) - Math.sin(q.a + Math.PI / 4));
  for (const p of pods) {
    const at = iso.p(
      t.c[0] + Math.cos(p.a) * (t.r + 0.12),
      t.c[1] + Math.sin(p.a) * (t.r + 0.12),
      p.z,
    );
    pod(kit, at, 0.3 * iso.k * 1.2247, p.n === rabbitAt ? 'rabbit' : 'person');
  }
}

/** Neo's tower, his pod in front of it, and which way he lies in it (feet toward us). */
const NEO_TOWER = { c: [2.05, 2.25] as const, r: 0.46 };
const POD_C: V3 = [2.85, 3.05, 1.3];
const POD_YAW = Math.PI / 4 - 0.2;
/** Half length and half width of the pod's cradle, and the floor of the gel inside it. */
const POD_L = 1.05;
const POD_W = 0.5;
const GEL_FLOOR = POD_C[2] - 0.32;
const LOOP = 20;
/** The probe drifts in, looks him over, and lifts away. */
const PROBE_HOME: V3 = [3.95, 2.85, 3.0];
const PROBE_AWAY: V3 = [4.6, 1.4, 4.4];
const probeAt = (t: number): V3 => {
  const u = between(t, 9.0, 12.0) * (1 - between(t, 16.8, 19.2));
  const bob = Math.sin(t * 2.4) * 0.04;
  const p = mix(PROBE_AWAY, PROBE_HOME, u);
  return [p[0], p[1], p[2] + bob];
};
const probeNear = (t: number) => t > 11.4 && t < 17.0;

/** A point of the pod's oval cradle at angle `a` round its rim, `s` of the way out, height z. */
function podPt(kit: SceneKit, a: number, s: number, z: number): Pt {
  const f: readonly [number, number] = [-Math.sin(POD_YAW), Math.cos(POD_YAW)];
  const r: readonly [number, number] = [Math.cos(POD_YAW), Math.sin(POD_YAW)];
  const u = Math.cos(a) * POD_L * s;
  const v = Math.sin(a) * POD_W * s;
  return kit.iso.p(POD_C[0] + f[0] * u + r[0] * v, POD_C[1] + f[1] * u + r[1] * v, z);
}
const rim = (kit: SceneKit, s: number, z: number, from = 0, to = Math.PI * 2, n = 28): Pt[] =>
  Array.from({ length: n + 1 }, (_, i) => podPt(kit, from + ((to - from) * i) / n, s, z));
/** The half of the rim nearer the viewer, as angles round the cradle. */
const NEAR: readonly [number, number] = [
  -Math.PI / 2 + POD_YAW - Math.PI / 4,
  Math.PI / 2 + POD_YAW - Math.PI / 4,
];

// ---- Neo in the pod. Every pose is lifted so his lowest point rests on the gel floor.
const NEO_ASLEEP_POD: Look = {
  ...NEO_POD,
  face: { ...NEO_POD.face, eyes: 'closed', mouth: 'closed' },
};
const resting = (p: Pose): number => {
  const J = solve(pose({ ...p, yaw: p.yaw + POD_YAW }), NEO_POD.body).J;
  return GEL_FLOOR + 0.08 - Math.min(...Object.values(J).map((j) => j[2]));
};
/** On his back under the gel, arms at his sides, the back of his head on the cradle. */
const LIE: Pose = pose({
  pitch: -1.42,
  nod: 0.3,
  lHip: 0.12,
  rHip: 0.1,
  lKnee: 0.25,
  rKnee: 0.3,
  lSwing: 0.15,
  rSwing: 0.12,
  lOut: 0.18,
  rOut: 0.2,
  lElbow: 0.3,
  rElbow: 0.35,
});
const BREATH: Pose = { ...LIE, bend: 0.06, nod: 0.36 };
/** The first jolt awake: back arched, hands up out of the gel. */
const JOLT: Pose = {
  ...LIE,
  pitch: -1.2,
  bend: -0.15,
  nod: 0.6,
  lSwing: 1.1,
  rSwing: 1.0,
  lElbow: 1.6,
  rElbow: 1.5,
};
/** Sitting up, legs out straight in the gel, hands gripping the rim. */
const SAT: Pose = pose({
  bend: 0.25,
  nod: 0.15,
  lHip: 1.45,
  rHip: 1.4,
  lKnee: 0.2,
  rKnee: 0.25,
  lSwing: 0.45,
  rSwing: 0.4,
  lOut: 0.85,
  rOut: 0.9,
  lElbow: 0.55,
  rElbow: 0.6,
});
/** Doubled over, retching up the gel, a hand at his throat. */
const COUGH: Pose = { ...SAT, bend: 0.6, nod: 0.45, lSwing: 1.6, lOut: 0.2, lElbow: 2.3 };
const at = (p: Pose): V3 => [POD_C[0], POD_C[1], resting(p)];
const NEO_BEATS: Beat[] = [
  { t: 0, pose: LIE, at: at(LIE), yaw: POD_YAW, look: NEO_ASLEEP_POD },
  { t: 2.2, pose: BREATH, at: at(BREATH) },
  { t: 4.4, pose: LIE, at: at(LIE) },
  { t: 5.4, look: NEO_POD },
  { t: 5.9, pose: JOLT, at: at(JOLT), ease: 'out' },
  { t: 6.6, pose: JOLT },
  { t: 7.8, pose: SAT, at: at(SAT) },
  { t: 8.6, pose: COUGH, at: at(COUGH) },
  { t: 9.4, pose: SAT, at: at(SAT) },
  { t: 9.9, pose: COUGH, at: at(COUGH) },
  { t: 10.6, pose: SAT, at: at(SAT) },
  // He looks round at the field of pods, then up at the machine coming for him.
  { t: 11.6, pose: { ...SAT, turn: -0.95, nod: 0.05 } },
  { t: 12.8, pose: { ...SAT, turn: 0.8, nod: -0.05 } },
  { t: 13.8, pose: { ...SAT, turn: 0.55, nod: -0.55, bend: 0.05 }, at: at({ ...SAT, bend: 0.05 }) },
  { t: 16.4, pose: { ...SAT, turn: 0.55, nod: -0.55, bend: 0.05 } },
  { t: 17.2, pose: SAT, at: at(SAT) },
  { t: 18.8, pose: LIE, at: at(LIE) },
  { t: 19.2, look: NEO_ASLEEP_POD },
  { t: LOOP, pose: LIE },
];

/** Cables from the plugs in his back and arms to his tower. */
function cables(kit: SceneKit, s: ActorState): void {
  const { iso, print } = kit;
  const f = placed(kit, s);
  const { J, F } = f.sk;
  const plugs: V3[] = [
    add(J.neck, apply(F.upper, [0, -0.08, -0.02])),
    add(J.chest, apply(F.upper, [0.08, -0.1, 0])),
    add(J.chest, apply(F.upper, [-0.08, -0.1, 0.03])),
    add(J.waist, apply(F.lower, [0.05, -0.1, 0])),
    mix3(J.lSh, J.lEl, 0.5),
    mix3(J.rSh, J.rEl, 0.5),
  ];
  for (const [i, p] of plugs.entries()) {
    const from = f.project(p);
    const to = iso.p(NEO_TOWER.c[0] + 0.25 + (i % 3) * 0.1, NEO_TOWER.c[1] + 0.3, 1.2 + i * 0.3);
    const mid: Pt = [(from[0] + to[0]) / 2 + 3, (from[1] + to[1]) / 2 + 6];
    kit.line([from, mid, to], 0.9, { amp: 0.2, taper: 0.05 });
    print.fill(polyPath(ellipsePoints(from[0], from[1], 0.7, 0.7, 8)), { black: 1 });
  }
}

/** The probe: a black machine with hanging legs and one red eye. */
function probe(kit: SceneKit, bot: V3): void {
  const { iso, print } = kit;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const knee = iso.p(bot[0] + Math.cos(a) * 0.5, bot[1] + Math.sin(a) * 0.5, bot[2] - 0.2);
    const foot = iso.p(
      bot[0] + Math.cos(a) * 0.35,
      bot[1] + Math.sin(a) * 0.35,
      bot[2] - 1.0 - (i % 2) * 0.3,
    );
    kit.line([iso.pv(bot), knee, foot], 0.8, { amp: 0.1, taper: 0.4 });
  }
  const bc = iso.pv(bot);
  kit.face(ellipsePoints(bc[0], bc[1], 10, 6.5, 24), { black: 0.7, blue: 0.5 }, { outline: 0.8 });
  print.erase(polyPath(ellipsePoints(bc[0] - 3, bc[1] - 3.5, 4, 1, 12, -0.2)));
  kit.face(
    ellipsePoints(bc[0], bc[1] - 3, 6, 3.5, 20),
    { black: 0.7, blue: 0.4 },
    { outline: 0.4 },
  );
  const eye = [bc[0] - 4, bc[1] + 1] as const;
  kit.face(ellipsePoints(eye[0], eye[1], 1.8, 1.4, 12), { red: 1 }, { outline: 0.3 });
  print.erase(polyPath(ellipsePoints(eye[0] - 0.4, eye[1] - 0.3, 0.6, 0.4, 8)));
}

/** Pairs of towers the current jumps between, near their tops, and when each one fires. */
const ARCS: {
  a: readonly [number, number];
  b: readonly [number, number];
  z: number;
  on: number;
}[] = [
  { a: [0.75, 0.75], b: [2.6, 0.6], z: 3.2, on: 0 },
  { a: [2.6, 0.6], b: [4.4, 0.85], z: 3.4, on: 0.4 },
  { a: [0.7, 2.65], b: [2.05, 2.25], z: 3.0, on: 0.8 },
  { a: [2.05, 2.25], b: [4.55, 2.6], z: 3.35, on: 0.2 },
  { a: [4.4, 0.85], b: [4.55, 2.6], z: 2.9, on: 1.1 },
];
const ARC_PERIOD = 1.5;

/**
 * The real world, first seen: a field of power-plant towers studded with pods under a
 * storm, current jumping between them. Neo wakes in his opened pod, sits up choking on the
 * gel with the cables still in him, looks round at the field, and up at the probe machine
 * drifting in to look at him. The rabbit sleeps in one of the far pods.
 */
export const theHarvest: SceneDef = {
  id: 'the-harvest',
  room: { w: W, d: D, h: H },
  k: 60,
  seed: 1503,
  loop: LOOP,
  poster: 13.9,
  draw(kit) {
    const { iso, print } = kit;
    const r = kit.fixed;

    // ---- Slab, black ground, and the storm painted on the backdrops.
    const t = 0.16;
    kit.face([iso.p(-t, D, -0.4), iso.p(W, D, -0.4), iso.p(W, D, 0), iso.p(-t, D, 0)], {
      blue: 0.7,
      green: 0.3,
      black: 0.5,
    });
    kit.face([iso.p(W, -t, -0.4), iso.p(W, D, -0.4), iso.p(W, D, 0), iso.p(W, -t, 0)], {
      blue: 0.7,
      green: 0.35,
      black: 0.6,
    });
    kit.face(iso.floor(0, 0, W, D), GROUND);
    const back = iso.wallX(0, 0, W, 0, H);
    kit.face(back, SKY);
    const side = iso.wallY(0, 0, D, 0, H);
    kit.face(side, SKY_SIDE);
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
      blue: 0.7,
      black: 0.6,
    });
    kit.face([iso.p(-t, D, 0), iso.p(0, D, 0), iso.p(0, D, H), iso.p(-t, D, H)], {
      blue: 0.7,
      black: 0.5,
    });

    // Distant towers on the backdrop, fading into the haze, freckled with pod light.
    const bm = quadMap(sideQuad(kit, '+y', 0, 0, W, 0, H));
    const sm = quadMap(sideQuad(kit, '+x', 0, 0, D, 0, H));
    for (const [map, count] of [
      [bm, 9],
      [sm, 7],
    ] as const) {
      for (let i = 0; i < count; i++) {
        const u = (i + 0.3 + r() * 0.4) / count;
        const wdt = 0.02 + r() * 0.02;
        const top = 0.15 + r() * 0.35;
        kit.face(
          [map(u - wdt, 1), map(u + wdt, 1), map(u + wdt, top), map(u - wdt, top)],
          { blue: 0.75, green: 0.5, black: 0.25 },
          { outline: 0 },
        );
        for (let k = 0; k < 9; k++) {
          const [px, py] = map(u + (r() - 0.5) * wdt * 1.6, top + r() * (1 - top));
          print.fill(polyPath(ellipsePoints(px, py, 0.5, 0.9, 6)), { red: 0.7 });
        }
      }
    }
    // Lightning across the back of the storm.
    const bolt: Pt[] = [];
    let u = 0.72;
    for (let v = 0.05; v < 0.55; v += 0.05) {
      u += (r() - 0.5) * 0.05;
      bolt.push(bm(u, v));
    }
    const gc = bolt[3]!;
    steppedLight(
      print,
      3,
      (i) => ellipsePoints(gc[0], gc[1], 50 - i * 14, 40 - i * 11, 30),
      (i, n) => lightTones(SKY, { blue: 0.35, green: 0.1 }, (i + 1) / n),
      { knockout: true, clip: polyPath(back), seed: kit.seed() },
    );
    kit.line(bolt, 1.4, { amp: 0.2, taper: 0.3, ink: 'blue' });
    print.erase(
      polyPath(
        bolt
          .map(([x, y]) => [x + 0.2, y] as const)
          .concat([...bolt].reverse().map(([x, y]) => [x - 0.25, y] as const)),
      ),
    );
    kit.line(
      [bolt[4]!, [bolt[4]![0] + 14, bolt[4]![1] + 8], [bolt[4]![0] + 20, bolt[4]![1] + 20]],
      0.6,
      {
        amp: 0.2,
        ink: 'blue',
      },
    );

    // Cable web strung between the towers, sagging.
    const towers: Tower[] = [
      { c: [0.75, 0.75], r: 0.42, top: H },
      { c: [2.6, 0.6], r: 0.38, top: H },
      { c: [4.4, 0.85], r: 0.42, top: H },
      { c: [0.7, 2.65], r: 0.36, top: H },
      { c: [4.55, 2.6], r: 0.36, top: H },
      { c: [2.05, 2.25], r: 0.46, top: H },
    ];
    for (let i = 0; i < 14; i++) {
      const a = towers[Math.floor(r() * towers.length)]!;
      const b = towers[Math.floor(r() * towers.length)]!;
      if (a === b) continue;
      const za = 1 + r() * 3.5;
      const zb = 1 + r() * 3.5;
      const pts: Pt[] = [];
      for (let k = 0; k <= 12; k++) {
        const s = k / 12;
        pts.push(
          iso.p(
            a.c[0] + (b.c[0] - a.c[0]) * s,
            a.c[1] + (b.c[1] - a.c[1]) * s,
            za + (zb - za) * s - Math.sin(s * Math.PI) * 0.6,
          ),
        );
      }
      kit.line(pts, 0.4, { amp: 0.1, taper: 0.05 });
    }

    // Hoses snaking over the ground, thick and ribbed, with a wet highlight.
    const hoses = (y0: number, y1: number, n: number) => {
      for (let i = 0; i < n; i++) {
        const pts: Pt[] = [];
        const x0 = r() * W;
        const x1 = r() * W;
        const ya = y0 + r() * (y1 - y0);
        const yb = y0 + r() * (y1 - y0);
        for (let k = 0; k <= 14; k++) {
          const s = k / 14;
          pts.push(
            iso.p(x0 + (x1 - x0) * s, ya + (yb - ya) * s + Math.sin(s * 6 + i) * 0.15, 0.06),
          );
        }
        kit.line(pts, 2.4, { amp: 0.2, taper: 0.02 });
        kit.line(
          pts.map(([x, y]) => [x - 0.4, y - 0.5] as const),
          0.35,
          { amp: 0.1, taper: 0.2, ink: 'blue' },
        );
      }
    };
    hoses(0.1, 2.4, 10);

    // ---- The towers, farthest first. The rabbit sleeps in a pod on the far right tower.
    const sorted = [...towers].sort((a, b) => a.c[0] + a.c[1] - (b.c[0] + b.c[1]));
    const neoTower = towers[5]!;
    for (const tw of sorted) {
      if (tw === neoTower) continue;
      tower(kit, tw, tw === towers[2] ? 7 : -1);
    }
    hoses(2.4, D - 0.1, 9);

    // ---- Neo's tower, and the long cradle of his pod in front of it.
    tower(kit, neoTower);
    kit.line(
      [iso.p(neoTower.c[0] + 0.3, neoTower.c[1] + 0.3, 1.0), iso.p(POD_C[0], POD_C[1], 0.9)],
      4,
      {
        amp: 0.1,
      },
    );
    kit.face(rim(kit, 1.18, POD_C[2]), { red: 0.75, blue: 0.2 }, { outline: 0.6 });
    kit.face(rim(kit, 1, POD_C[2] - 0.01), { red: 0.55, blue: 0.05 }, { outline: 0.4 });
  },
  motion: [
    // Current jumping between the towers: each arc flickers on for a few frames of its own.
    {
      fps: 12,
      period: ARC_PERIOD,
      draw(kit, t) {
        const { iso, print } = kit;
        for (const [k, arc] of ARCS.entries()) {
          const phase = (t - arc.on + ARC_PERIOD) % ARC_PERIOD;
          if (phase > 0.42) continue;
          const frame = Math.floor(t * 12);
          const pts: Pt[] = [];
          for (let i = 0; i <= 10; i++) {
            const s = i / 10;
            const jitter = i === 0 || i === 10 ? 0 : (hash(k * 97 + frame * 13 + i) - 0.5) * 0.35;
            pts.push(
              iso.p(
                arc.a[0] + (arc.b[0] - arc.a[0]) * s + jitter,
                arc.a[1] + (arc.b[1] - arc.a[1]) * s - jitter,
                arc.z + Math.sin(s * Math.PI) * 0.25 + jitter * 0.6,
              ),
            );
          }
          // A blue halo, then the white-hot core knocked out of it.
          kit.line(pts, 2.2, { amp: 0.15, taper: 0.1, ink: 'blue' });
          print.erase(
            polyPath(strokeOutline(pts, { w: 0.9, seed: frame + k, amp: 0.1, taper: 0.1 })),
          );
          for (const end of [pts[0]!, pts[pts.length - 1]!]) {
            print.erase(polyPath(ellipsePoints(end[0], end[1], 2.2, 2.2, 10)));
            kit.line(
              [
                ...ellipsePoints(end[0], end[1], 3.2, 3.2, 10),
                ellipsePoints(end[0], end[1], 3.2, 3.2, 10)[0]!,
              ],
              0.5,
              {
                amp: 0.3,
                ink: 'blue',
              },
            );
          }
        }
      },
    },
    // The probe and its searchlight, which finds him once it is close.
    {
      fps: 12,
      draw(kit, t) {
        const bot = probeAt(t);
        if (probeNear(t)) {
          const bc = kit.iso.pv(bot);
          const lit = kit.iso.pv([POD_C[0], POD_C[1], POD_C[2] + 0.5]);
          steppedLight(
            kit.print,
            3,
            (i) => {
              const w = 12 - i * 3.5;
              return [
                [bc[0] - 2, bc[1] + 2],
                [bc[0] + 2, bc[1] + 2],
                [lit[0] + w, lit[1] + w * 0.4],
                [lit[0] - w, lit[1] - w * 0.4],
              ];
            },
            (i) => ({ blue: 0.06 + i * 0.04 }),
            { knockout: true, seed: 3 },
          );
        }
        probe(kit, bot);
      },
    },
    // Neo: asleep under the gel, jolting awake, sitting up retching, looking round at the field
    // and up at the machine, then slipping back. The near lip of the pod stays in front of him.
    actor(NEO_POD, NEO_BEATS, {
      after: (kit, _t, s) => {
        cables(kit, s);
        const { print } = kit;
        // The gel stands over his legs, the foot end of the cradle; his body rises out of it
        // toward the head end. Then the cradle's rim, all round, over everything.
        const gel = rim(kit, 0.97, GEL_FLOOR + 0.2, -1.2, 1.2, 20);
        kit.face(gel, { red: 0.62, blue: 0.22, black: 0.08 }, { outline: 0.3 });
        const band = new Path2D();
        band.addPath(polyPath(rim(kit, 1.18, POD_C[2])));
        band.addPath(polyPath(rim(kit, 1.0, POD_C[2])));
        print.fill(band, { red: 0.75, blue: 0.2 }, { rule: 'evenodd' });
        kit.line(rim(kit, 1.18, POD_C[2]), 0.6, { amp: 0.1, taper: 0 });
        kit.line(rim(kit, 1.0, POD_C[2]), 0.4, { amp: 0.1, taper: 0 });
        // Gel dripping over the rim.
        for (let i = 0; i < 9; i++) {
          const a = NEAR[0] + ((i + 0.5) / 9) * (NEAR[1] - NEAR[0]);
          const p = podPt(kit, a, 1.18, POD_C[2]);
          print.fill(polyPath(ellipsePoints(p[0], p[1] + 1.5, 0.5, 1.6 + (i % 3) * 0.7, 8)), {
            red: 0.85,
          });
        }
      },
    }),
  ],
};

/** A stable pseudo-random number in 0..1 for an integer. */
function hash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}
