import { SIT } from '@engine/figure/poses';
import { pose } from '@engine/figure/skeleton';
import { ellipsePoints, polyPath, type Pt } from '@engine/geom';
import type { Tones } from '@engine/ink/inks';
import type { V3 } from '@engine/iso/iso';
import { drawRoom } from '@engine/iso/room';
import { actor } from '@engine/motion/timeline';
import type { SceneDef, SceneKit } from '@engine/types';
import { ZION_A, ZION_B } from '../figures/cast';
import { rabbitPoints } from '../lib/rabbit';

const W = 6.2;
const D = 4.6;
const H = 4.0;
const LOOP = 12;
const STEEL: Tones = { blue: 0.5, green: 0.25, black: 0.3 };
const STEEL_DARK: Tones = { blue: 0.55, green: 0.3, black: 0.5 };
const RUST: Tones = { red: 0.45, green: 0.35, black: 0.35 };

/** The APUs on the dock floor, each with its pilot strapped in the open cage. */
const APUS: { at: V3; look: typeof ZION_A; phase: number }[] = [
  { at: [1.5, 2.3, 0], look: ZION_A, phase: 0 },
  { at: [3.3, 2.9, 0], look: ZION_B, phase: 0.35 },
  { at: [4.9, 2.0, 0], look: ZION_A, phase: 0.7 },
];
const COCKPIT = 1.55;
const firing = (t: number, phase: number) => (t * 6 + phase * 6) % 1 < 0.35;

/** An armoured personnel unit: two digitigrade legs, a cage, and two guns cocked at the sky. */
function apu(kit: SceneKit, at: V3, t: number, phase: number, part: 'back' | 'front'): void {
  const { iso, print } = kit;
  const [x, y] = at;
  const recoil = firing(t, phase) ? 0.04 : 0;
  if (part === 'back') {
    for (const s of [-1, 1]) {
      const hip = iso.p(x + s * 0.35, y, COCKPIT);
      const knee = iso.p(x + s * 0.45, y + 0.35, 0.8);
      const foot = iso.p(x + s * 0.4, y - 0.1, 0.05);
      kit.line([hip, knee, foot], 4, { amp: 0.1, taper: 0.1 });
      kit.face(ellipsePoints(foot[0], foot[1], 6, 2.5, 14), STEEL_DARK, { outline: 0.5 });
    }
    // The rabbit, stencilled on the first unit's hip plate.
    if (at === APUS[0]!.at) {
      const pts = rabbitPoints(0, 0, 1).map(([u, v]) =>
        iso.p(x - 0.45 + u * 0.18, y + 0.02, COCKPIT - 0.05 - v * 0.2),
      );
      kit.face(pts, { red: 0.05 }, { outline: 0.3 });
    }
    kit.box(x - 0.45, y - 0.35, COCKPIT - 0.1, x + 0.45, y + 0.25, COCKPIT, STEEL, {
      outline: 0.6,
    });
    return;
  }
  // The cage bars in front of the pilot, then the guns on either side.
  for (let k = 0; k < 4; k++) {
    const xx = x - 0.4 + k * 0.27;
    kit.line([iso.p(xx, y + 0.25, COCKPIT), iso.p(xx, y + 0.25, COCKPIT + 1.0)], 0.6, { amp: 0 });
  }
  kit.line(
    [iso.p(x - 0.45, y + 0.25, COCKPIT + 1.0), iso.p(x + 0.45, y + 0.25, COCKPIT + 1.0)],
    1.0,
    {
      amp: 0,
    },
  );
  for (const s of [-1, 1]) {
    const base: V3 = [x + s * 0.6, y, COCKPIT + 0.6];
    const muzzle: V3 = [x + s * 0.75, y - 0.55 + recoil, COCKPIT + 1.9 - recoil];
    kit.box(
      base[0] - 0.12,
      base[1] - 0.2,
      base[2] - 0.2,
      base[0] + 0.12,
      base[1] + 0.2,
      base[2] + 0.15,
      RUST,
      { outline: 0.5 },
    );
    kit.line([iso.pv(base), iso.pv(muzzle)], 3.2, { amp: 0, taper: 0 });
    kit.line([iso.pv(base), iso.pv(muzzle)], 1.0, { amp: 0, taper: 0, ink: 'blue' });
    if (firing(t, phase)) {
      const m = iso.pv(muzzle);
      const star: Pt[] = Array.from({ length: 12 }, (_, k) => {
        const a = (k / 12) * Math.PI * 2;
        const r = k % 2 ? 2 : 6;
        return [m[0] + Math.cos(a) * r, m[1] + Math.sin(a) * r - 2];
      });
      print.erase(polyPath(star));
      print.fill(polyPath(ellipsePoints(m[0], m[1] - 2, 2.5, 2.5, 10)), { red: 0.6, green: 0.6 });
    }
  }
}

/** A Sentinel: a dark head with a cluster of red eyes and a trail of hooked tentacles. */
function sentinel(kit: SceneKit, at: V3, t: number, seed: number): void {
  const { iso, print } = kit;
  const c = iso.pv(at);
  const u = 1.7;
  for (let k = 0; k < 7; k++) {
    const a = -0.6 + (k / 6) * 1.2 + Math.sin(t * 5 + k + seed) * 0.15;
    const len = (14 + (k % 3) * 4) * u;
    const mid: Pt = [c[0] + Math.sin(a) * len * 0.5, c[1] - Math.cos(a) * len * 0.5 + 3];
    const end: Pt = [c[0] + Math.sin(a + 0.3) * len, c[1] - Math.cos(a) * len + 8];
    kit.line([c, mid, end], 0.8, { amp: 0.2, taper: 0.7 });
  }
  kit.face(
    ellipsePoints(c[0], c[1], 6 * u, 4.5 * u, 16),
    { black: 0.85, blue: 0.3 },
    { outline: 0.6 },
  );
  for (let k = 0; k < 4; k++) {
    const e: Pt = [c[0] + (-3 + k * 2) * u, c[1] + (1 + (k % 2)) * u];
    print.erase(polyPath(ellipsePoints(e[0], e[1], 1.2 * u, 1.2 * u, 8)));
    print.fill(polyPath(ellipsePoints(e[0], e[1], 0.8 * u, 0.8 * u, 8)), { red: 1 });
  }
}

const PILOT = pose({
  ...SIT,
  bend: 0.1,
  lSwing: 1.0,
  rSwing: 1.0,
  lElbow: 0.8,
  rElbow: 0.8,
  lOut: 0.4,
  rOut: 0.4,
});

/**
 * The siege of Zion: the dock under attack, the APUs planted on their steel legs and firing
 * straight up into the Sentinels pouring down through the dome, shell cases raining around
 * them. The rabbit is stencilled on an APU.
 */
export const siegeOfZion: SceneDef = {
  id: 'siege-of-zion',
  room: { w: W, d: D, h: H },
  k: 42,
  seed: 2601,
  loop: LOOP,
  poster: 5,
  draw(kit) {
    const { iso } = kit;
    drawRoom(kit, {
      floor: { blue: 0.4, green: 0.2, black: 0.3 },
      backWall: { blue: 0.55, green: 0.3, black: 0.35 },
      sideWall: { blue: 0.6, green: 0.35, black: 0.42 },
      slabFront: { blue: 0.55, black: 0.5 },
      slabSide: { blue: 0.55, black: 0.65 },
    });
    // Deck plates, girders up the walls, the dock doors.
    for (let x = 0.6; x < W; x += 0.6)
      kit.line([iso.p(x, 0, 0), iso.p(x, D, 0)], 0.3, { amp: 0.05, taper: 0 });
    for (let x = 0.4; x < W; x += 1.0)
      kit.box(x, 0, 0, x + 0.15, 0.12, H, STEEL_DARK, { outline: 0.5 });
    for (let y = 0.4; y < D; y += 1.0)
      kit.box(0, y, 0, 0.12, y + 0.15, H, STEEL_DARK, { outline: 0.5 });
    for (const z of [1.4, 2.8]) kit.line([iso.p(0, 0.01, z), iso.p(W, 0.01, z)], 1.4, { amp: 0 });
  },
  motion: [
    // Sentinels streaming down from the top of the room, back and forth across it.
    {
      fps: 12,
      period: 3,
      draw(kit, t) {
        for (let i = 0; i < 9; i++) {
          const v = (t / 3 + i / 9) % 1;
          const x = 0.6 + ((i * 1.37) % 5);
          const y = 0.5 + ((i * 0.71) % 2.2);
          sentinel(kit, [x + Math.sin(v * 5 + i) * 0.4, y, H + 0.6 - v * 1.6], t, i);
        }
      },
    },
    ...APUS.flatMap((a) => [
      {
        fps: 12,
        period: 1,
        draw: (kit: SceneKit, t: number) => apu(kit, a.at, t, a.phase, 'back'),
      },
      actor(
        a.look,
        [
          {
            t: 0,
            pose: PILOT,
            at: [a.at[0], a.at[1] - 0.05, COCKPIT - 0.47],
            yaw: Math.PI / 2 + 0.6,
          },
        ],
        {
          fps: 12,
          period: 1,
          after: (kit, t) => apu(kit, a.at, t, a.phase, 'front'),
        },
      ),
    ]),
    // Spent cases pouring off the guns and bouncing on the deck.
    {
      fps: 12,
      period: 1,
      draw(kit, t) {
        for (const a of APUS)
          for (let i = 0; i < 6; i++) {
            const v = (t + i / 6) % 1;
            const s = i % 2 ? 1 : -1;
            const p = kit.iso.p(
              a.at[0] + s * (0.7 + v * 0.2),
              a.at[1] + 0.2,
              (COCKPIT + 0.7) * (1 - v * v),
            );
            kit.print.fill(polyPath(ellipsePoints(p[0], p[1], 1.2, 0.6, 6, v * 8)), {
              red: 0.5,
              green: 0.6,
            });
          }
      },
    },
  ],
};
