import { STAND } from '@engine/figure/poses';
import { ellipsePoints, polyPath, type Pt } from '@engine/geom';
import type { Tones } from '@engine/ink/inks';
import type { V3 } from '@engine/iso/iso';
import { drawRoom } from '@engine/iso/room';
import { lightTones, steppedLight } from '@engine/light/rings';
import { actor } from '@engine/motion/timeline';
import type { SceneDef } from '@engine/types';
import { NEO_BLIND } from '../figures/cast';
import { quadMap, sideQuad } from '../lib/props';
import { rabbitPoints } from '../lib/rabbit';

const W = 6;
const D = 4.4;
const H = 4.2;
const LOOP = 16;
const SKY: Tones = { red: 0.6, blue: 0.3, black: 0.15 };
const SKY_SIDE: Tones = { red: 0.65, blue: 0.38, black: 0.25 };
const GROUND: Tones = { red: 0.3, blue: 0.45, black: 0.55 };

/** Neo on the end of a narrow walkway, facing the face in the swarm. */
const NEO_AT: V3 = [3.3, 2.6, 0.35];
/** The face: points on the back wall, as (u, v) on its map, that the swarm settles into. */
const FACE: [number, number][] = (() => {
  const out: [number, number][] = [];
  for (let k = 0; k < 140; k++) {
    const a = (k / 140) * Math.PI * 2;
    out.push([0.5 + Math.cos(a) * 0.17, 0.42 + Math.sin(a) * 0.28]);
  }
  for (const [cx, cy] of [
    [0.43, 0.36],
    [0.57, 0.36],
  ] as const)
    for (let k = 0; k < 18; k++) {
      const a = (k / 18) * Math.PI * 2;
      out.push([cx + Math.cos(a) * 0.035, cy + Math.sin(a) * 0.025]);
    }
  for (let k = 0; k < 16; k++) out.push([0.5, 0.38 + k * 0.009]);
  for (let k = 0; k < 20; k++) out.push([0.44 + k * 0.006, 0.56 + Math.sin(k / 3.2) * 0.008]);
  return out;
})();

/**
 * Machine City: a sky of red fire over towers of light, Neo blind at the end of the
 * walkway, and the swarm pouring together into the face of the machines to hear him out.
 * The rabbit is a knot of the swarm off to one side.
 */
export const machineCity: SceneDef = {
  id: 'machine-city',
  room: { w: W, d: D, h: H },
  k: 42,
  seed: 2801,
  loop: LOOP,
  poster: 10,
  draw(kit) {
    const { iso, print } = kit;
    const paths = drawRoom(kit, {
      floor: GROUND,
      backWall: SKY,
      sideWall: SKY_SIDE,
      slabFront: { red: 0.4, blue: 0.5, black: 0.55 },
      slabSide: { red: 0.4, blue: 0.5, black: 0.7 },
    });
    // The glow behind the face, and the spires of the city burning with light.
    const g = iso.p(3.0, 0, 2.4);
    steppedLight(
      print,
      4,
      (i) => ellipsePoints(g[0], g[1], 110 - i * 24, 90 - i * 20, 36),
      (i, n) => lightTones(SKY, { red: 0.3, green: 0.3 }, (i + 1) / n),
      { knockout: true, clip: paths.backWall!, seed: kit.seed() },
    );
    const back = quadMap(sideQuad(kit, '+y', 0.003, 0, W, 0, H));
    const side = quadMap(sideQuad(kit, '+x', 0.003, 0, D, 0, H));
    const r = kit.fixed;
    for (const m of [back, side])
      for (let i = 0; i < 9; i++) {
        const u = (i + 0.3 + r() * 0.4) / 9;
        const w = 0.012 + r() * 0.02;
        const top = 0.35 + r() * 0.4;
        kit.face(
          [m(u - w, 1), m(u + w, 1), m(u + w * 0.4, top), m(u - w * 0.4, top)],
          { red: 0.35, blue: 0.6, black: 0.6 },
          { outline: 0.3 },
        );
        for (let k = 0; k < 6; k++) {
          const p = m(u, top + (k * (1 - top)) / 6);
          print.erase(polyPath(ellipsePoints(p[0], p[1], 0.7, 0.5, 6)));
          print.fill(polyPath(ellipsePoints(p[0], p[1], 0.5, 0.3, 6)), { red: 0.5, green: 0.6 });
        }
      }
    // The walkway out over the drop, and its rail.
    kit.box(2.0, 2.4, 0, 3.6, 2.8, 0.35, {
      top: { blue: 0.3, black: 0.3 },
      left: { blue: 0.5, black: 0.5 },
      right: { blue: 0.55, black: 0.6 },
    });
    kit.line([iso.p(2.0, 2.8, 1.25), iso.p(3.6, 2.8, 1.25)], 0.6, { amp: 0.1 });
  },
  motion: [
    // The swarm: thousands of motes streaming in from the edges, settling into the face and
    // breathing, then streaming out again at the end of the loop.
    {
      fps: 8,
      draw(kit, t) {
        const { print } = kit;
        const back = quadMap(sideQuad(kit, '+y', 0.005, 0, W, 0, H));
        const settle = Math.min(1, t / 4) * Math.min(1, (LOOP - t) / 2.5);
        for (const [i, [u, v]] of FACE.entries()) {
          const a = i * 2.39996;
          const far = 0.35 + (i % 7) * 0.05;
          const uu = u + Math.cos(a + t * 0.6) * far * (1 - settle) + Math.sin(t * 2 + i) * 0.004;
          const vv =
            v + Math.sin(a + t * 0.6) * far * 0.8 * (1 - settle) + Math.cos(t * 2 + i) * 0.004;
          const p = back(uu, vv);
          print.fill(polyPath(ellipsePoints(p[0], p[1], 2.2, 1.6, 6)), { black: 1, blue: 0.4 });
        }
        // The rabbit, a knot of motes hanging apart from the rest.
        for (const [u, v] of rabbitPoints(0, 0, 1)) {
          const p = back(0.12 + u * 0.08 + Math.sin(t + u) * 0.003, 0.2 + v * 0.1);
          print.fill(polyPath(ellipsePoints(p[0], p[1], 0.9, 0.7, 6)), { black: 0.9, blue: 0.4 });
        }
      },
    },
    // Stray machines crossing the sky.
    {
      fps: 8,
      period: 4,
      draw(kit, t) {
        for (let i = 0; i < 5; i++) {
          const v = (t / 4 + i / 5) % 1;
          const p: Pt = kit.iso.p(0.2 + v * 5.6, 0.4 + i * 0.6, 3.2 + Math.sin(v * 6 + i) * 0.3);
          kit.line([p, [p[0] - 6, p[1] + 3], [p[0] - 9, p[1] + 1]], 0.5, { amp: 0.3 });
          kit.print.fill(polyPath(ellipsePoints(p[0], p[1], 1.8, 1.3, 8)), { black: 0.9 });
        }
      },
    },
    // Neo, blind, standing still with his head lifted toward the voice.
    actor(NEO_BLIND, [
      { t: 0, pose: { ...STAND, nod: -0.25 }, at: NEO_AT, yaw: Math.PI * 0.85 },
      { t: 6, pose: { ...STAND, nod: -0.3, turn: 0.15 } },
      { t: 11, pose: { ...STAND, nod: -0.2 } },
      { t: LOOP, pose: { ...STAND, nod: -0.25 } },
    ]),
  ],
};
