import { SIT_STILL } from '@engine/figure/poses';
import { ellipsePoints, polyPath } from '@engine/geom';
import type { Tones } from '@engine/ink/inks';
import type { V3 } from '@engine/iso/iso';
import { drawRoom } from '@engine/iso/room';
import { lightTones, steppedLight } from '@engine/light/rings';
import { actor } from '@engine/motion/timeline';
import type { SceneDef, SceneKit } from '@engine/types';
import { ORACLE, SATI } from '../figures/cast';
import { printGlyph } from '../lib/glyphs';
import { quadMap, sideQuad } from '../lib/props';
import { rabbitPoints } from '../lib/rabbit';

const W = 6;
const D = 4.4;
const H = 3.4;
const LOOP = 16;
const SKY: Tones = { red: 0.35, green: 0.2 };
const SKY_SIDE: Tones = { red: 0.45, green: 0.2, blue: 0.1 };
const GRASS: Tones = { green: 0.55, red: 0.2, black: 0.1 };
const PATH: Tones = { red: 0.25, green: 0.3, black: 0.08 };

const BENCH = { x0: 2.3, x1: 3.9, y0: 2.0, y1: 2.45 };
const ORACLE_AT: V3 = [3.4, 2.25, 0];
const SATI_AT: V3 = [2.75, 2.25, 0];
const LOOK_YAW = Math.PI + 0.5;

/** A park bench: slatted seat and back on iron ends, its back on the far side. */
function bench(kit: SceneKit, part: 'back' | 'seat'): void {
  const { x0, x1, y0, y1 } = BENCH;
  const iron = { black: 0.75, green: 0.1 };
  const wood = {
    top: { red: 0.4, green: 0.35 },
    left: { red: 0.45, green: 0.35, black: 0.2 },
    right: { red: 0.45, green: 0.35, black: 0.35 },
  };
  if (part === 'back') {
    kit.box(x0, y0 - 0.06, 0.5, x1, y0, 0.95, wood, { outline: 0.5 });
    for (const x of [x0 + 0.05, x1 - 0.1]) kit.box(x, y0 - 0.06, 0, x + 0.05, y0, 0.95, iron);
    return;
  }
  for (const x of [x0 + 0.05, x1 - 0.1]) kit.box(x, y1 - 0.06, 0, x + 0.05, y1, 0.42, iron);
  kit.box(x0, y0, 0.42, x1, y1, 0.46, wood, { outline: 0.5 });
}

/**
 * Sunrise: the last scene of the trilogy. A city park in the first light, the Oracle and
 * Sati on a bench watching the sunrise Sati made, the city behind them faintly built of
 * code. Sati points; the Oracle turns to her. The rabbit is a cloud.
 */
export const sunrise: SceneDef = {
  id: 'sunrise',
  room: { w: W, d: D, h: H },
  k: 44,
  seed: 2901,
  loop: LOOP,
  poster: 6,
  draw(kit) {
    const { iso, print } = kit;
    const paths = drawRoom(kit, {
      floor: GRASS,
      backWall: SKY,
      sideWall: SKY_SIDE,
      slabFront: { green: 0.5, red: 0.3, black: 0.4 },
      slabSide: { green: 0.5, red: 0.3, black: 0.55 },
    });
    // The sun coming up behind the skyline, in bands of red and gold.
    const s = iso.p(1.6, 0, 1.2);
    steppedLight(
      print,
      5,
      (i) => ellipsePoints(s[0], s[1], 150 - i * 28, 120 - i * 22, 40),
      (i, n) => lightTones(SKY, { red: 0.1, green: 0.4 }, (i + 1) / n),
      { knockout: true, clip: paths.backWall!, seed: kit.seed() },
    );
    // The skyline: blocks against the sky, their windows made of code.
    const back = quadMap(sideQuad(kit, '+y', 0.003, 0, W, 0, H));
    const side = quadMap(sideQuad(kit, '+x', 0.003, 0, D, 0, H));
    const r = kit.fixed;
    for (const m of [back, side])
      for (let i = 0; i < 10; i++) {
        const u0 = i / 10 + 0.01;
        const top = 0.5 + r() * 0.3;
        kit.face(
          [m(u0, 1), m(u0 + 0.08, 1), m(u0 + 0.08, top), m(u0, top)],
          { red: 0.4, blue: 0.35, black: 0.25 },
          { outline: 0.3 },
        );
        for (let k = 0; k < 3; k++)
          printGlyph(
            print,
            700 + i * 5 + k,
            (a, b) => m(u0 + 0.02 + a * 0.03, top + 0.05 + k * 0.08 + b * 0.04),
            { w: 0.3, strokeSeed: i + k },
          );
      }
    // The rabbit, a cloud low over the rooftops.
    const cloud = rabbitPoints(0, 0, 1).map(([u, v]) => back(0.62 + u * 0.12, 0.18 + v * 0.1));
    print.fill(polyPath(cloud), { red: 0.05 });
    kit.line([...cloud, cloud[0]!], 0.3, { amp: 0.3, ink: 'red' });
    // A gravel path, a lamp post and a tree.
    kit.face(iso.floor(0, 2.6, W, 3.3, 0.002), PATH, { outline: 0.3 });
    kit.box(4.8, 1.6, 0, 4.86, 1.66, 2.4, { black: 0.7, green: 0.2 });
    kit.face(
      ellipsePoints(iso.p(4.83, 1.63, 2.45)[0], iso.p(4.83, 1.63, 2.45)[1], 3, 4, 12),
      { red: 0.2, green: 0.4 },
      { outline: 0.5 },
    );
    const t0 = iso.p(0.9, 1.4, 0);
    kit.line([t0, iso.p(0.9, 1.4, 1.6)], 2.5, { amp: 0.3, taper: 0.3 });
    const crown = iso.p(0.9, 1.4, 2.1);
    kit.face(
      ellipsePoints(crown[0], crown[1], 30, 24, 24),
      { green: 0.65, black: 0.25, blue: 0.2 },
      { outline: 0.6, amp: 1.2 },
    );
    bench(kit, 'back');
  },
  motion: [
    // Birds crossing the sunrise.
    {
      fps: 8,
      period: 8,
      draw(kit, t) {
        for (let i = 0; i < 5; i++) {
          const v = (t / 8 + i / 5) % 1;
          const p = kit.iso.p(0.3 + v * 5.4, 0.3 + i * 0.25, 2.6 + Math.sin(v * 9 + i) * 0.15);
          const flap = Math.sin(t * 9 + i) * 1.5;
          kit.line([[p[0] - 3, p[1] - flap], p, [p[0] + 3, p[1] - flap]], 0.4, { amp: 0 });
        }
      },
    },
    // The Oracle, sitting, turning to Sati when she points.
    actor(
      ORACLE,
      [
        { t: 0, pose: SIT_STILL, at: ORACLE_AT, yaw: LOOK_YAW },
        { t: 6.5, pose: { ...SIT_STILL, turn: -0.6 } },
        { t: 10.0, pose: { ...SIT_STILL, turn: -0.6, nod: 0.1 } },
        { t: 11.5, pose: SIT_STILL },
      ],
      { before: (kit) => bench(kit, 'seat') },
    ),
    // Sati, swinging her legs, pointing up at what she painted.
    actor(SATI, [
      { t: 0, pose: { ...SIT_STILL, lKnee: 0.9 }, at: SATI_AT, yaw: LOOK_YAW },
      { t: 1.0, pose: { ...SIT_STILL, rKnee: 0.9 } },
      { t: 2.0, pose: { ...SIT_STILL, lKnee: 0.9 } },
      { t: 3.0, pose: { ...SIT_STILL, rKnee: 0.9 } },
      { t: 5.6, pose: SIT_STILL },
      { t: 6.2, pose: { ...SIT_STILL, rSwing: 2.2, rElbow: 0.1, nod: -0.3 } },
      { t: 9.6, pose: { ...SIT_STILL, rSwing: 2.2, rElbow: 0.1, nod: -0.3 } },
      { t: 10.4, pose: { ...SIT_STILL, turn: 0.6 } },
      { t: 13.0, pose: { ...SIT_STILL, lKnee: 0.9 } },
      { t: 14.0, pose: { ...SIT_STILL, rKnee: 0.9 } },
      { t: 15.0, pose: { ...SIT_STILL, lKnee: 0.9 } },
    ]),
  ],
};
