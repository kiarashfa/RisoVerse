import { STAND, SIT } from '@engine/figure/poses';
import { pose } from '@engine/figure/skeleton';
import { ellipsePoints, polyPath } from '@engine/geom';
import type { Tones } from '@engine/ink/inks';
import type { V3 } from '@engine/iso/iso';
import { actor } from '@engine/motion/timeline';
import type { SceneDef, SceneKit } from '@engine/types';
import { TRINITY, TWIN } from '../figures/cast';
import { rbox } from '../lib/props';
import { whiteRabbit } from '../lib/rabbit';

const W = 7;
const D = 4.2;
const LOOP = 12;
const ROAD: Tones = { blue: 0.45, green: 0.2, black: 0.35 };
/** Lanes along x: traffic runs toward +x in the near lanes; Trinity rides against it. */
const LANES = [0.75, 1.55, 2.35, 3.15];

/** A saloon car of length 4 m along x, nose toward +x, centred on (x, y). */
function car(kit: SceneKit, x: number, y: number, tones: Tones, plate = false): void {
  const { iso, print } = kit;
  if (x < -2 || x > W + 2) return;
  const x0 = Math.max(0, x - 2.0);
  const x1 = Math.min(W, x + 2.0);
  if (x1 - x0 < 0.2) return;
  kit.box(x0, y - 0.45, 0.2, x1, y + 0.45, 0.75, {
    top: tones,
    left: { ...tones, black: (tones.black ?? 0) + 0.15 },
    right: { ...tones, black: (tones.black ?? 0) + 0.3 },
  });
  const c0 = Math.max(x0, x - 1.0);
  const c1 = Math.min(x1, x + 0.7);
  if (c1 > c0)
    kit.box(c0, y - 0.4, 0.75, c1, y + 0.4, 1.15, {
      top: tones,
      left: { blue: 0.35, black: 0.4 },
      right: { blue: 0.4, black: 0.5 },
    });
  for (const wx of [x - 1.3, x + 1.3])
    if (wx > x0 && wx < x1) {
      const w = iso.p(wx, y + 0.45, 0.2);
      kit.face(ellipsePoints(w[0], w[1], 4, 5, 14, 0.5), { black: 0.95 }, { outline: 0 });
    }
  if (plate && x - 2.0 >= 0) {
    // The rabbit on the licence plate at its tail.
    const p = iso.p(x - 2.0, y, 0.38);
    kit.face(ellipsePoints(p[0], p[1], 3.2, 1.8, 4, 0.5), { green: 0.05 }, { outline: 0.4 });
    whiteRabbit(print, p[0] - 1.2, p[1] - 1.4, 2.8, { seed: 3, outline: 0.25 });
  }
}

/** The cars, each on its own lane and speed, streaming toward +x; `near` picks those in front of her. */
function traffic(kit: SceneKit, t: number, near: boolean): void {
  const span = W + 4;
  const cars: [number, number, Tones, number][] = [
    [0, LANES[0]!, { red: 0.6, blue: 0.3 }, 1],
    [0.45, LANES[1]!, { green: 0.4, blue: 0.4 }, 2],
    [0.15, LANES[3]!, { blue: 0.15, black: 0.2 }, 1],
    [0.7, LANES[0]!, { red: 0.2, green: 0.4 }, 1],
    [0.9, LANES[3]!, { black: 0.7 }, 1],
  ];
  const placedCars = cars
    .map(([ph, y, tone, sp], i) => ({ x: -2 + ((ph + (t / LOOP) * sp) % 1) * span, y, tone, i }))
    .filter((c) => c.y > BIKE[1] === near)
    .sort((a, b) => a.x + a.y - (b.x + b.y));
  for (const c of placedCars) car(kit, c.x, c.y, c.tone, c.i === 2);
}

const RIDE = pose({
  ...SIT,
  pitch: 0.55,
  dz: -0.05,
  lSwing: 1.4,
  rSwing: 1.4,
  lElbow: 0.5,
  rElbow: 0.5,
  lOut: 0.3,
  rOut: 0.3,
  flutter: -0.8,
});
/** Trinity's bike holds the middle of the frame; the road and traffic stream past under her. */
const BIKE: V3 = [3.6, 2.35, 0];
/** The Twins on the far shoulder, one of them flickering into ghost and back. */
const TWINS: V3[] = [
  [1.4, 3.75, 0],
  [2.1, 3.85, 0],
];

/**
 * The freeway: a slice of road, traffic pouring one way, Trinity on the motorcycle threading
 * against it, and the Twins on the shoulder in white, one of them fading in and out of
 * phase. The rabbit is a licence plate.
 */
export const theFreeway: SceneDef = {
  id: 'the-freeway',
  room: { w: W, d: D, h: 2.2 },
  k: 44,
  seed: 2401,
  loop: LOOP,
  poster: 3,
  draw(kit) {
    const { iso } = kit;
    kit.face([iso.p(0, D, -0.4), iso.p(W, D, -0.4), iso.p(W, D, 0), iso.p(0, D, 0)], {
      blue: 0.5,
      black: 0.4,
    });
    kit.face([iso.p(W, 0, -0.4), iso.p(W, D, -0.4), iso.p(W, D, 0), iso.p(W, 0, 0)], {
      blue: 0.5,
      black: 0.55,
    });
    kit.face(iso.floor(0, 0, W, D), ROAD);
    // The shoulder and the concrete barrier behind it.
    kit.face(
      iso.floor(0, 3.5, W, D, 0.002),
      { blue: 0.3, green: 0.15, black: 0.2 },
      { outline: 0.4 },
    );
    kit.box(0, 0, 0, W, 0.25, 0.9, {
      top: { blue: 0.15 },
      left: { blue: 0.25, black: 0.1 },
      right: { blue: 0.3, black: 0.2 },
    });
    for (let x = 0.3; x < W; x += 1.2) kit.box(x, 0.0, 0.9, x + 0.06, 0.06, 2.0, { black: 0.6 });
  },
  motion: [
    // Lane markings and traffic streaming toward +x, all on the loop.
    {
      fps: 12,
      period: 2,
      draw(kit, t) {
        const { iso } = kit;
        const off = (t / 2) * 2.4;
        for (const y of [1.15, 1.95, 2.75])
          for (let x = -2.4 + (off % 2.4); x < W; x += 2.4)
            kit.face(
              iso.floor(Math.max(0, x), y - 0.04, Math.min(W, x + 1.2), y + 0.04, 0.003),
              { green: 0.05 },
              { outline: 0 },
            );
      },
    },
    // Traffic behind her lane, then Trinity, then the traffic in front of her.
    { fps: 12, draw: (kit, t) => traffic(kit, t, false) },
    // Trinity on the bike, low over the tank; the bike drawn under her.
    actor(TRINITY, [{ t: 0, pose: RIDE, at: [BIKE[0], BIKE[1], 0.35], yaw: Math.PI / 2 }], {
      fps: 6,
      period: 1,
      before: (kit) => {
        rbox(
          kit,
          BIKE[0],
          BIKE[1],
          0.25,
          1.6,
          0.28,
          0.35,
          Math.PI / 2,
          { red: 0.7, black: 0.3 },
          { outline: 0.6 },
        );
        for (const dx of [-0.65, 0.65]) {
          const w = kit.iso.p(BIKE[0] + dx, BIKE[1] + 0.14, 0.3);
          kit.face(ellipsePoints(w[0], w[1], 5, 6, 16, 0.5), { black: 0.95 }, { outline: 0 });
        }
        const lamp = kit.iso.p(BIKE[0] - 0.8, BIKE[1] + 0.1, 0.6);
        kit.print.erase(
          polyPath([lamp, [lamp[0] - 40, lamp[1] + 6], [lamp[0] - 40, lamp[1] + 22]]),
        );
      },
    }),
    { fps: 12, draw: (kit, t) => traffic(kit, t, true) },
    // The Twins, one going translucent and solid again.
    ...TWINS.map((at, i) =>
      actor(TWIN, [{ t: 0, pose: STAND, at, yaw: -2.3 }], {
        fps: 8,
        period: 3,
        visible: (t) => i === 0 || Math.floor(t * 8) % 3 !== 0 || t < 1.5,
      }),
    ),
  ],
};
