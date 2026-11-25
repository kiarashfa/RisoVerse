import { STAND } from '@engine/figure/poses';
import { sampleClip } from '@engine/figure/skeleton';
import { ellipsePoints, polyPath, type Pt } from '@engine/geom';
import type { Tones } from '@engine/ink/inks';
import type { V3 } from '@engine/iso/iso';
import { drawRoom } from '@engine/iso/room';
import { lightTones, steppedLight } from '@engine/light/rings';
import { actor, type Beat } from '@engine/motion/timeline';
import type { SceneDef, SceneKit } from '@engine/types';
import { MORPHEUS_ZION, ZION_A, ZION_B } from '../figures/cast';
import { DANCE, DANCE_B } from '../lib/moves';
import { quadMap, sideQuad } from '../lib/props';
import { rabbitPoints } from '../lib/rabbit';

const W = 6;
const D = 4.6;
const H = 3.4;
const LOOP = 16;
const ROCK: Tones = { red: 0.45, blue: 0.2, black: 0.12 };
const ROCK_SIDE: Tones = { red: 0.5, blue: 0.28, black: 0.22 };
const FLOOR: Tones = { red: 0.35, blue: 0.15, black: 0.12 };
const FIRE: Tones = { red: 0.85, green: 0.35 };

/** Morpheus's ledge at the back, the fires either side, the crowd in front. */
const LEDGE = { x0: 2.2, x1: 3.8, y0: 0, y1: 0.9, z: 1.0 };
const FIRES: V3[] = [
  [1.1, 1.2, 0],
  [4.9, 1.1, 0],
];
const CROWD: { at: V3; look: typeof ZION_A; clip: typeof DANCE; phase: number }[] = [
  { at: [1.6, 2.2, 0], look: ZION_A, clip: DANCE, phase: 0 },
  { at: [2.5, 2.0, 0], look: ZION_B, clip: DANCE_B, phase: 0.2 },
  { at: [3.4, 2.2, 0], look: ZION_A, clip: DANCE_B, phase: 0.45 },
  { at: [4.3, 2.1, 0], look: ZION_B, clip: DANCE, phase: 0.7 },
  { at: [2.0, 3.1, 0], look: ZION_B, clip: DANCE, phase: 0.33 },
  { at: [3.0, 3.25, 0], look: ZION_A, clip: DANCE_B, phase: 0.6 },
  { at: [4.0, 3.15, 0], look: ZION_A, clip: DANCE, phase: 0.85 },
  { at: [1.2, 3.6, 0], look: ZION_A, clip: DANCE_B, phase: 0.1 },
  { at: [4.9, 3.6, 0], look: ZION_B, clip: DANCE, phase: 0.55 },
];
/** Drum beats per second: everyone dances on the same pulse, from their own foot. */
const BEAT = 1.0;

const dance = (c: (typeof CROWD)[number]): Beat[] =>
  Array.from({ length: Math.round(LOOP / 0.25) + 1 }, (_, k) => {
    const t = k * 0.25;
    return {
      t,
      pose: sampleClip(c.clip, t * BEAT + c.phase),
      at: c.at,
      yaw: -0.5 + (c.phase - 0.5) * 0.8,
      ease: 'linear' as const,
    };
  });

/** A fire in a brazier: a stone bowl and flames that change shape every frame. */
function brazier(kit: SceneKit, at: V3, t: number): void {
  const { iso, print } = kit;
  kit.box(at[0] - 0.25, at[1] - 0.25, 0, at[0] + 0.25, at[1] + 0.25, 0.55, ROCK_SIDE);
  const base = iso.p(at[0], at[1], 0.55);
  for (let k = 0; k < 3; k++) {
    const h = 14 + Math.sin(t * 9 + k * 2.1 + at[0]) * 4 + k * 3;
    const w = 6 - k * 1.6;
    const flame: Pt[] = [
      [base[0] - w, base[1]],
      [base[0] - w * 0.6, base[1] - h * 0.5],
      [base[0] + Math.sin(t * 7 + k) * 2, base[1] - h],
      [base[0] + w * 0.6, base[1] - h * 0.45],
      [base[0] + w, base[1]],
    ];
    print.fill(polyPath(flame), k === 2 ? {} : k ? { red: 0.6, green: 0.6 } : FIRE);
  }
}

/**
 * Zion's temple: a cavern of red rock, fires burning in stone bowls, and the city dancing to
 * the drums while Morpheus stands on the ledge above them. The rabbit is an old painting on
 * the cavern wall.
 */
export const zionTemple: SceneDef = {
  id: 'zion-temple',
  room: { w: W, d: D, h: H },
  k: 46,
  seed: 2201,
  loop: LOOP,
  poster: 4,
  draw(kit) {
    const { iso, print } = kit;
    const paths = drawRoom(kit, {
      floor: FLOOR,
      backWall: ROCK,
      sideWall: ROCK_SIDE,
      slabFront: { red: 0.5, blue: 0.45, black: 0.5 },
      slabSide: { red: 0.5, blue: 0.5, black: 0.6 },
    });
    // Cracks and strata in the rock.
    const r = kit.fixed;
    const back = quadMap(sideQuad(kit, '+y', 0.003, 0, W, 0, H));
    const side = quadMap(sideQuad(kit, '+x', 0.003, 0, D, 0, H));
    for (const m of [back, side])
      for (let i = 0; i < 14; i++) {
        const u = r();
        const v = r();
        kit.line(
          [m(u, v), m(u + (r() - 0.5) * 0.15, v + 0.08), m(u + (r() - 0.5) * 0.2, v + 0.16)],
          0.4,
          {
            amp: 0.3,
          },
        );
      }
    // Firelight up the walls and across the floor.
    for (const f of FIRES) {
      const c = iso.p(f[0], f[1], 0);
      steppedLight(
        print,
        3,
        (i) => ellipsePoints(c[0], c[1], 90 - i * 24, 45 - i * 12, 30),
        (i, n) => lightTones(FLOOR, { red: 0.35, green: 0.25 }, (i + 1) / n),
        { knockout: true, clip: paths.floor, seed: kit.seed() },
      );
      const w = iso.p(f[0], 0, 1.4);
      steppedLight(
        print,
        3,
        (i) => ellipsePoints(w[0], w[1], 60 - i * 16, 70 - i * 18, 30),
        (i, n) => lightTones(ROCK, { red: 0.45, green: 0.3 }, (i + 1) / n),
        { knockout: true, clip: paths.backWall!, seed: kit.seed() },
      );
    }
    // The ledge Morpheus speaks from, and the rough steps up to it.
    kit.box(LEDGE.x0, LEDGE.y0, 0, LEDGE.x1, LEDGE.y1, LEDGE.z, {
      top: ROCK,
      left: ROCK_SIDE,
      right: { ...ROCK_SIDE, black: 0.6 },
    });
    for (let k = 0; k < 3; k++)
      kit.box(LEDGE.x1, 0.2 + k * 0.1, 0, LEDGE.x1 + 0.3, 0.7, (LEDGE.z * (k + 1)) / 3, ROCK_SIDE);
    // The rabbit, daubed in ochre on the wall like the cave paintings around it.
    for (let i = 0; i < 4; i++) {
      const pts = rabbitPoints(0, 0, 1, i % 2 === 0).map(([u, v]) =>
        back(0.08 + i * 0.05 + u * 0.035, 0.18 + v * 0.07),
      );
      if (i === 2) kit.line([...pts, pts[0]!], 0.5, { amp: 0.1, ink: 'red' });
      else
        kit.line(
          [back(0.08 + i * 0.05, 0.2), back(0.1 + i * 0.05, 0.26), back(0.09 + i * 0.05, 0.3)],
          0.5,
          {
            amp: 0.2,
            ink: 'red',
          },
        );
    }
  },
  motion: [
    { fps: 8, period: 2, draw: (kit, t) => FIRES.forEach((f) => brazier(kit, f, t)) },
    // Morpheus on the ledge, arms raised to the crowd, then lowered.
    actor(MORPHEUS_ZION, [
      { t: 0, pose: STAND, at: [3.0, 0.45, LEDGE.z], yaw: 0.6 },
      {
        t: 2.0,
        pose: {
          ...STAND,
          lSwing: 2.4,
          rSwing: 2.3,
          lOut: 0.6,
          rOut: 0.6,
          lElbow: 0.3,
          rElbow: 0.3,
        },
      },
      {
        t: 6.0,
        pose: {
          ...STAND,
          lSwing: 2.4,
          rSwing: 2.3,
          lOut: 0.6,
          rOut: 0.6,
          lElbow: 0.3,
          rElbow: 0.3,
        },
      },
      { t: 7.5, pose: STAND },
      { t: 12.0, pose: { ...STAND, rSwing: 1.2, rElbow: 0.3 } },
      { t: 14.5, pose: STAND },
    ]),
    // The crowd, back rows first.
    ...[...CROWD]
      .sort((a, b) => a.at[0] + a.at[1] - (b.at[0] + b.at[1]))
      .map((c) => actor(c.look, dance(c), { fps: 8 })),
    // Sweat and dust in the firelight.
    {
      fps: 8,
      period: 4,
      draw(kit, t) {
        for (let i = 0; i < 16; i++) {
          const v = ((t / 4) * 1.5 + i / 16) % 1;
          const p = kit.iso.p(0.8 + ((i * 0.37) % 4.6), 1.6 + ((i * 0.53) % 2.4), 0.8 + v * 2.2);
          kit.print.fill(polyPath(ellipsePoints(p[0], p[1], 0.5, 0.5, 6)), {
            red: 0.6,
            green: 0.5,
          });
        }
      },
    },
  ],
};
