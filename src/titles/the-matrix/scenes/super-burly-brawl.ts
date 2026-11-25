import { STAND } from '@engine/figure/poses';
import { ellipsePoints, polyPath } from '@engine/geom';
import type { Tones } from '@engine/ink/inks';
import type { V3 } from '@engine/iso/iso';
import { actor, between, type Beat } from '@engine/motion/timeline';
import type { SceneDef } from '@engine/types';
import { NEO, SMITH } from '../figures/cast';
import { FLY, PUNCH, REEL } from '../lib/moves';
import { whiteRabbit } from '../lib/rabbit';

const W = 6.4;
const D = 4.6;
const H = 3.8;
const LOOP = 12;
const STREET: Tones = { green: 0.45, blue: 0.4, black: 0.4 };
const FACADE: Tones = { green: 0.45, blue: 0.35, black: 0.3 };

/** Smiths lining the street in the rain, watching. */
const WATCHERS: V3[] = [
  [0.6, 0.6, 0],
  [1.4, 0.45, 0],
  [2.3, 0.5, 0],
  [4.0, 0.45, 0],
  [4.9, 0.55, 0],
  [5.8, 0.6, 0],
  [0.5, 3.9, 0],
  [5.9, 3.9, 0],
];
const CRATER: V3 = [3.2, 2.4, 0];
/** Where they meet in the air, and when. */
const CLASH: V3 = [3.2, 2.3, 1.6];
const HIT = [3.0, 7.5];

function flight(from: V3, side: 1 | -1, look: 'neo' | 'smith'): Beat[] {
  // Yaw PI/2 faces -x: the one coming from the right faces left.
  const yaw = side > 0 ? Math.PI / 2 : -Math.PI / 2;
  const meet: V3 = [CLASH[0] + side * 0.55, CLASH[1], CLASH[2] - 0.5];
  const knock: V3 = [CLASH[0] + side * 1.6, CLASH[1] + 0.2, 1.1];
  const beats: Beat[] = [{ t: 0, pose: FLY, at: from, yaw }];
  for (const h of HIT) {
    beats.push(
      { t: h - 1.4, pose: FLY, at: from },
      { t: h, pose: PUNCH, at: meet, ease: 'in' },
      { t: h + 0.35, pose: REEL, at: knock, ease: 'out' },
      { t: h + 1.6, pose: look === 'neo' ? FLY : { ...FLY, nod: -0.6 }, at: from },
    );
  }
  beats.push({ t: LOOP, pose: FLY, at: from });
  return beats;
}

/**
 * The Super Burly Brawl: a city street in a downpour, every face at every window and kerb
 * Smith's, and the last two of them meeting in the air over a crater. Every hit throws a
 * ring of rain off them. The rabbit is reflected in a puddle.
 */
export const superBurlyBrawl: SceneDef = {
  id: 'super-burly-brawl',
  room: { w: W, d: D, h: H },
  k: 42,
  seed: 2701,
  loop: LOOP,
  poster: 3.1,
  draw(kit) {
    const { iso, print } = kit;
    kit.face([iso.p(0, D, -0.4), iso.p(W, D, -0.4), iso.p(W, D, 0), iso.p(0, D, 0)], {
      green: 0.5,
      black: 0.5,
    });
    kit.face([iso.p(W, 0, -0.4), iso.p(W, D, -0.4), iso.p(W, D, 0), iso.p(W, 0, 0)], {
      green: 0.5,
      black: 0.65,
    });
    kit.face(iso.floor(0, 0, W, D), STREET);
    // Facades along the back, windows, the side wall.
    kit.face(iso.wallX(0, 0, W, 0, H), FACADE);
    kit.face(iso.wallY(0, 0, D, 0, H), { ...FACADE, black: 0.4 });
    for (let x = 0.3; x < W - 0.3; x += 0.7)
      for (let z = 1.2; z < H - 0.3; z += 0.8)
        kit.face(
          iso.wallX(0.003, x, x + 0.35, z, z + 0.5),
          { green: 0.6, blue: 0.4, black: 0.55 },
          { outline: 0.5 },
        );
    // The crater, its broken rim and the water standing in it.
    const c = iso.p(CRATER[0], CRATER[1], 0);
    kit.face(
      ellipsePoints(c[0], c[1], 70, 35, 30),
      { green: 0.6, blue: 0.5, black: 0.55 },
      { outline: 0.8, amp: 1.5 },
    );
    kit.face(
      ellipsePoints(c[0], c[1] + 4, 52, 25, 30),
      { blue: 0.5, green: 0.3, black: 0.3 },
      { outline: 0.4 },
    );
    whiteRabbit(print, c[0] + 22, c[1] - 2, 10, { seed: 4, flip: true });
    // Kerbs.
    kit.box(0, 0, 0, W, 0.25, 0.12, STREET);
  },
  motion: [
    // The watching Smiths, motionless in the rain.
    ...WATCHERS.slice(0, 6).map((at) =>
      actor(
        SMITH,
        [{ t: 0, pose: STAND, at, yaw: Math.atan2(-(CRATER[0] - at[0]), CRATER[1] - at[1]) }],
        {
          fps: 0,
        },
      ),
    ),
    actor(SMITH, flight([5.5, 2.2, 1.8], 1, 'smith')),
    actor(NEO, flight([0.9, 2.4, 1.8], -1, 'neo')),
    ...WATCHERS.slice(6).map((at) =>
      actor(
        SMITH,
        [{ t: 0, pose: STAND, at, yaw: Math.atan2(-(CRATER[0] - at[0]), CRATER[1] - at[1]) }],
        {
          fps: 0,
        },
      ),
    ),
    // The shock ring and spray off each hit, and lightning that whites out the sky.
    {
      fps: 12,
      draw(kit, t) {
        const { iso, print } = kit;
        for (const h of HIT) {
          const u = between(t, h, h + 0.8);
          if (u <= 0 || u >= 1) continue;
          const c = iso.pv(CLASH);
          kit.line(ellipsePoints(c[0], c[1], 10 + u * 60, 5 + u * 30, 30), 1.2 * (1 - u) + 0.2, {
            amp: 0.3,
            closed: true,
            ink: 'green',
          });
          print.erase(polyPath(ellipsePoints(c[0], c[1], 6 * (1 - u), 6 * (1 - u), 10)));
        }
        if (t % 6 > 4.9 && t % 6 < 5.05) {
          kit.face(iso.wallX(0.004, 0, W, H - 0.6, H), { green: 0.04 }, { outline: 0 });
        }
      },
    },
    // Rain over everything.
    {
      fps: 12,
      period: 1,
      draw(kit, t) {
        const { iso, print } = kit;
        for (let i = 0; i < 160; i++) {
          const x = (i * 0.413) % W;
          const y = (i * 0.677) % D;
          const z = (H + 0.5) * (1 - ((t + i / 160) % 1));
          const p = iso.p(x, y, z);
          const s = polyPath([
            [p[0] - 0.12, p[1]],
            [p[0] + 0.12, p[1]],
            [p[0] - 1.1, p[1] + 6],
            [p[0] - 1.3, p[1] + 6],
          ]);
          if (i % 3) print.erase(s);
          else print.ink(s, 'green', 0.8);
        }
      },
    },
  ],
};
