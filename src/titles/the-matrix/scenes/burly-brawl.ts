import { STAND } from '@engine/figure/poses';
import { pose } from '@engine/figure/skeleton';
import { ellipsePoints, polyPath } from '@engine/geom';
import type { Tones } from '@engine/ink/inks';
import type { V3 } from '@engine/iso/iso';
import { drawRoom } from '@engine/iso/room';
import { actor, perform, placed, type ActorState, type Beat } from '@engine/motion/timeline';
import type { SceneDef, SceneKit } from '@engine/types';
import { NEO, SMITH } from '../figures/cast';
import { GUARD, PUNCH, REEL } from '../lib/moves';
import { quadMap, sideQuad } from '../lib/props';
import { rabbitPoints } from '../lib/rabbit';
import { nearer } from '../lib/stage';

const W = 6;
const D = 4.6;
const H = 2.4;
const LOOP = 14;
const PAVING: Tones = { blue: 0.2, green: 0.12, black: 0.12 };
const WALL: Tones = { blue: 0.3, green: 0.2, black: 0.15 };

const CENTRE: V3 = [3.0, 2.4, 0];
/** The ring of Smiths: each waits, rushes in on his turn, takes the pole and is thrown back. */
const RING = 8;
const RADIUS = 1.45;
const TURN = LOOP / RING;
const ringAt = (k: number, r: number): V3 => {
  const a = (k / RING) * Math.PI * 2 + 0.3;
  return [CENTRE[0] + Math.cos(a) * r, CENTRE[1] + Math.sin(a) * r * 0.85, 0];
};
const yawTo = (p: V3, q: V3) => Math.atan2(-(q[0] - p[0]), q[1] - p[1]);

/** Neo holds the pole across his body in both hands and turns to meet each Smith in turn. */
const POLE = pose({
  ...GUARD,
  lSwing: 1.25,
  lOut: 0.1,
  lElbow: 0.7,
  rSwing: 1.15,
  rOut: 0.1,
  rElbow: 0.55,
  twist: 0.2,
});
const SWING = {
  ...POLE,
  twist: -0.6,
  side: 0.1,
  lSwing: 1.5,
  rSwing: 1.4,
  lElbow: 0.2,
  rElbow: 0.15,
};

function smithBeats(k: number): Beat[] {
  const home = ringAt(k, RADIUS + 0.35);
  const close = ringAt(k, 0.62);
  const flung = ringAt(k, RADIUS + 0.9);
  const t0 = k * TURN;
  const toNeo = yawTo(home, CENTRE);
  return [
    { t: 0, pose: GUARD, at: home, yaw: toNeo },
    { t: t0, pose: GUARD, at: home },
    { t: t0 + 0.55, pose: PUNCH, at: close, ease: 'in' },
    { t: t0 + 0.8, pose: REEL, at: ringAt(k, 1.0) },
    { t: t0 + 1.2, pose: REEL, at: flung, ease: 'out' },
    { t: t0 + 1.6, pose: { ...REEL, bend: 0.4 } },
    { t: t0 + 2.6, pose: STAND, at: home },
    { t: t0 + 3.0, pose: GUARD },
    { t: LOOP + 0.01, pose: GUARD, at: home },
  ];
}
const neoBeats: Beat[] = Array.from({ length: RING }, (_, k) => {
  const t0 = k * TURN;
  const yaw = yawTo(CENTRE, ringAt(k, RADIUS));
  return [
    { t: t0 + 0.2, pose: POLE, at: CENTRE, yaw },
    { t: t0 + 0.72, pose: SWING, yaw: yaw - 0.4 },
    { t: t0 + 1.2, pose: POLE },
  ] as Beat[];
}).flat();
const smithTracks = Array.from({ length: RING }, (_, k) => perform(SMITH, smithBeats(k), LOOP));
const neoTrack = perform(NEO, neoBeats, LOOP);
const allBut = (k: number): ((t: number) => ActorState)[] =>
  [neoTrack, ...smithTracks].filter((_, i) => i !== k);

/** The steel pole, from one fist out past the other. */
function pole(kit: SceneKit, s: ActorState): void {
  const f = placed(kit, s);
  const a = f.sk.J.lWr;
  const b = f.sk.J.rWr;
  const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const p0 = f.project([a[0] - d[0] * 2.2, a[1] - d[1] * 2.2, a[2] - d[2] * 2.2]);
  const p1 = f.project([b[0] + d[0] * 2.2, b[1] + d[1] * 2.2, b[2] + d[2] * 2.2]);
  kit.line([p0, p1], 1.3, { amp: 0, taper: 0 });
  kit.line([p0, p1], 0.35, { amp: 0, taper: 0, ink: 'blue' });
}

/**
 * The Burly Brawl: a schoolyard of grey paving, a bare tree, and Smith after Smith coming
 * at Neo one at a time while he spins the steel pole and throws each one back. The rabbit is
 * a drift of fallen leaves.
 */
export const burlyBrawl: SceneDef = {
  id: 'burly-brawl',
  room: { w: W, d: D, h: H },
  k: 46,
  seed: 2301,
  loop: LOOP,
  poster: 0.75,
  draw(kit) {
    const { iso, print } = kit;
    drawRoom(kit, {
      floor: PAVING,
      backWall: WALL,
      sideWall: WALL,
      slabFront: { blue: 0.35, black: 0.35 },
      slabSide: { blue: 0.35, black: 0.5 },
    });
    for (let x = 0.5; x < W; x += 0.5)
      kit.line([iso.p(x, 0, 0), iso.p(x, D, 0)], 0.2, { amp: 0.1, taper: 0 });
    for (let y = 0.5; y < D; y += 0.5)
      kit.line([iso.p(0, y, 0), iso.p(W, y, 0)], 0.2, { amp: 0.1, taper: 0 });
    // Brick piers along the wall, and a bare tree in the corner.
    const back = quadMap(sideQuad(kit, '+y', 0.003, 0, W, 0, H));
    for (let u = 0.1; u < 1; u += 0.2)
      kit.face(
        [back(u, 1), back(u + 0.03, 1), back(u + 0.03, 0), back(u, 0)],
        { red: 0.4, blue: 0.3, black: 0.3 },
        { outline: 0.4 },
      );
    const trunk = iso.p(0.7, 0.7, 0);
    const top = iso.p(0.7, 0.7, 2.2);
    kit.line([trunk, top], 3, { amp: 0.4, taper: 0.4 });
    const r = kit.fixed;
    for (let i = 0; i < 9; i++) {
      const s = 0.4 + r() * 0.5;
      const from = iso.p(0.7, 0.7, 2.2 * s);
      const to = iso.p(0.7 + (r() - 0.5) * 1.4, 0.7 + (r() - 0.5) * 1.4, 2.2 * s + 0.5 + r() * 0.5);
      kit.line([from, to], 1.2 - s, { amp: 0.4, taper: 0.6 });
    }
    // Fallen leaves, and in one drift of them the rabbit.
    for (let i = 0; i < 50; i++) {
      const p = iso.p(r() * W, r() * D, 0.01);
      print.fill(polyPath(ellipsePoints(p[0], p[1], 1.0, 0.5, 6, r() * 3)), {
        red: 0.5,
        green: 0.55,
      });
    }
    const rb = rabbitPoints(0, 0, 1).map(([u, v]) => iso.p(4.6 + u * 0.7, 0.6 + v * 0.5, 0.01));
    print.fill(polyPath(rb), { red: 0.5, green: 0.55 });
  },
  motion: [
    ...smithTracks.map((_, k) =>
      actor(SMITH, smithBeats(k), { cover: (kit, t, s) => nearer(kit, t, s.at, allBut(k + 1)) }),
    ),
    actor(NEO, neoBeats, {
      after: (kit, _t, s) => pole(kit, s),
      cover: (kit, t, s) => nearer(kit, t, s.at, allBut(0)),
    }),
    // Leaves coming down off the tree.
    {
      fps: 8,
      period: 5,
      draw(kit, t) {
        for (let i = 0; i < 6; i++) {
          const v = (t / 5 + i / 6) % 1;
          const p = kit.iso.p(
            0.5 + Math.sin(v * 9 + i) * 0.4 + i * 0.08,
            0.9 + i * 0.1,
            2.4 * (1 - v),
          );
          kit.print.fill(polyPath(ellipsePoints(p[0], p[1], 1.0, 0.5, 6, v * 9)), {
            red: 0.5,
            green: 0.55,
          });
        }
      },
    },
  ],
};
