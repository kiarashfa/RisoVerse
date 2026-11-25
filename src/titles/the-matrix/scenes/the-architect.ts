import { POINT, SIT_STILL, STAND } from '@engine/figure/poses';
import { ellipsePoints, polyPath, type Pt } from '@engine/geom';
import type { Tones } from '@engine/ink/inks';
import type { V3 } from '@engine/iso/iso';
import { drawRoom } from '@engine/iso/room';
import { actor } from '@engine/motion/timeline';
import type { SceneDef, SceneKit } from '@engine/types';
import { ARCHITECT, NEO } from '../figures/cast';
import { quadMap, rbox, sideQuad } from '../lib/props';
import { whiteRabbit } from '../lib/rabbit';
import { facing } from '../lib/stage';

const W = 5.4;
const D = 4.4;
const H = 3.0;
const LOOP = 16;
const WHITE: Tones = { black: 0.04 };
const SCREEN_OFF: Tones = { black: 0.55, blue: 0.2 };

const CHAIR: V3 = [2.0, 1.6, 0];
const NEO_AT: V3 = [4.3, 2.5, 0];
/** Rows and columns of monitors on each wall. */
const ROWS = 4;
const COLS_BACK = 9;
const COLS_SIDE = 7;

/** One monitor on a wall map: a thick bezel and a screen that shows Neo, static, or nothing. */
function monitor(
  kit: SceneKit,
  m: (u: number, v: number) => Pt,
  u0: number,
  v0: number,
  du: number,
  dv: number,
  state: number,
) {
  const q = [m(u0, v0 + dv), m(u0 + du, v0 + dv), m(u0 + du, v0), m(u0, v0)];
  kit.face(q, { black: 0.2, blue: 0.08 }, { outline: 0.4 });
  const g = quadMap(q);
  const screen = [g(0.12, 0.88), g(0.88, 0.88), g(0.88, 0.12), g(0.12, 0.12)];
  if (state === 0) {
    kit.face(screen, SCREEN_OFF, { outline: 0.2 });
    return;
  }
  kit.face(screen, { green: 0.15, blue: 0.25 }, { outline: 0.2 });
  const s = quadMap(screen);
  if (state === 1) {
    // Neo's head and shoulders, shouting back.
    const [hx, hy] = s(0.5, 0.42);
    const [ex] = s(0.7, 0.42);
    const r = Math.abs(ex - hx);
    kit.face(ellipsePoints(hx, hy, r * 0.7, r * 0.9, 12), { red: 0.3 }, { outline: 0.25 });
    kit.print.fill(polyPath(ellipsePoints(hx, hy - r * 0.55, r * 0.75, r * 0.45, 10)), {
      black: 0.9,
    });
    kit.face(
      [s(0.15, 1), s(0.85, 1), s(0.75, 0.75), s(0.25, 0.75)],
      { black: 0.8 },
      { outline: 0.2 },
    );
  } else {
    for (let k = 0; k < 6; k++)
      kit.line([s(0.1, 0.15 + k * 0.14), s(0.9, 0.15 + k * 0.14)], 0.2, { amp: 0.2, ink: 'blue' });
  }
}

/** Which screens are lit at t: they come on in a wave from the corner and change on their own. */
const stateAt = (i: number, t: number) => {
  const h = Math.sin(i * 12.9898 + Math.floor(t * 1.5 + i * 0.37) * 78.233) * 43758.5453;
  const f = h - Math.floor(h);
  return f < 0.12 ? 0 : f < 0.85 ? 1 : 2;
};

/**
 * The Architect's room: white, and walled with monitors, every one showing a different
 * Neo arguing back. The Architect sits in his chair and talks; Neo stands and listens, then
 * points at him. The rabbit is on one of the screens.
 */
export const theArchitect: SceneDef = {
  id: 'the-architect',
  room: { w: W, d: D, h: H },
  k: 50,
  seed: 2501,
  loop: LOOP,
  poster: 11,
  draw(kit) {
    const { iso, print } = kit;
    drawRoom(kit, {
      floor: WHITE,
      backWall: WHITE,
      sideWall: WHITE,
      slabFront: { black: 0.2 },
      slabSide: { black: 0.32 },
    });
    // The floor is white too; only the monitors' glow and his chair's shadow mark it.
    const c = iso.p(CHAIR[0], CHAIR[1], 0);
    kit.face(ellipsePoints(c[0], c[1], 18, 9, 18), { black: 0.08 }, { outline: 0 });
    // The rabbit, on one screen low in the corner of the side wall.
    const side = quadMap(sideQuad(kit, '+x', 0.01, 0, D, 0.2, H - 0.1));
    const [rx, ry] = side(0.06, 0.82);
    const [sx] = side(0.13, 0.82);
    whiteRabbit(print, Math.min(rx, sx), ry, Math.abs(sx - rx), { seed: 2, outline: 0.3 });
  },
  motion: [
    // The walls of monitors, flickering between faces, static and black.
    {
      fps: 3,
      period: 4,
      draw(kit, t) {
        const back = quadMap(sideQuad(kit, '+y', 0.01, 0, W, 0.2, H - 0.1));
        const side = quadMap(sideQuad(kit, '+x', 0.01, 0, D, 0.2, H - 0.1));
        let i = 0;
        for (let r = 0; r < ROWS; r++) {
          for (let c = 0; c < COLS_BACK; c++)
            monitor(kit, back, c / COLS_BACK, r / ROWS, 1 / COLS_BACK, 1 / ROWS, stateAt(i++, t));
          for (let c = 0; c < COLS_SIDE; c++) {
            if (r === ROWS - 1 && c === 0) continue;
            monitor(kit, side, c / COLS_SIDE, r / ROWS, 1 / COLS_SIDE, 1 / ROWS, stateAt(i++, t));
          }
        }
      },
    },
    // The Architect in his white armchair, a hand lifted as he lectures.
    actor(
      ARCHITECT,
      [
        { t: 0, pose: SIT_STILL, at: CHAIR, yaw: facing(CHAIR, NEO_AT) },
        { t: 2.0, pose: { ...SIT_STILL, rSwing: 1.0, rElbow: 1.2, rOut: 0.3, nod: -0.1 } },
        { t: 5.0, pose: SIT_STILL },
        { t: 8.0, pose: { ...SIT_STILL, lSwing: 0.9, lElbow: 1.4, lOut: 0.3 } },
        { t: 10.5, pose: SIT_STILL },
        { t: 14.0, pose: { ...SIT_STILL, nod: 0.15 } },
      ],
      {
        before: (kit) => {
          const y = facing(CHAIR, NEO_AT);
          rbox(
            kit,
            CHAIR[0] + Math.sin(y) * 0.25,
            CHAIR[1] - Math.cos(y) * 0.25,
            0,
            0.7,
            0.15,
            1.15,
            y,
            { black: 0.05 },
            { outline: 0.6 },
          );
          rbox(kit, CHAIR[0], CHAIR[1], 0, 0.7, 0.6, 0.45, y, { black: 0.06 }, { outline: 0.6 });
        },
      },
    ),
    // Neo, standing in his long coat, listening, then pointing at him.
    actor(NEO, [
      { t: 0, pose: STAND, at: NEO_AT, yaw: facing(NEO_AT, CHAIR) },
      { t: 6.0, pose: { ...STAND, nod: 0.1 } },
      { t: 11.0, pose: STAND },
      { t: 11.8, pose: POINT },
      { t: 13.6, pose: POINT },
      { t: 14.6, pose: STAND },
    ]),
  ],
};
