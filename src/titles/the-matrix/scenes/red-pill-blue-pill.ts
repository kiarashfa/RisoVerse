import type { Look } from '@engine/figure/look';
import { SIT } from '@engine/figure/poses';
import { reach } from '@engine/figure/reach';
import { add, apply, pose, solve, type Pose } from '@engine/figure/skeleton';
import { ellipsePoints, polyPath, type Pt } from '@engine/geom';
import type { Tones } from '@engine/ink/inks';
import { lightTones, steppedLight } from '@engine/light/rings';
import type { V3 } from '@engine/iso/iso';
import { actor, placed } from '@engine/motion/timeline';
import type { SceneDef, SceneKit } from '@engine/types';
import { MORPHEUS, NEO_RED_PILL } from '../figures/cast';
import { quadMap, sideQuad, turned, wingChair } from '../lib/props';
import { whiteRabbit } from '../lib/rabbit';

const W = 4.0;
const D = 3.0;
const H = 3.2;

const PANEL: Tones = { green: 0.55, blue: 0.4, red: 0.3, black: 0.06 };
const PANEL_SIDE: Tones = { green: 0.6, blue: 0.5, red: 0.25, black: 0.1 };
const FLOOR: Tones = { red: 0.5, green: 0.5, blue: 0.12, black: 0.1 };
const VELVET: Tones = { green: 0.7, blue: 0.4, black: 0.25 };

const LOOP = 20;
const WIN = { y0: 0.85, y1: 2.45, z0: 0.95, z1: 2.85 };
const TABLE_AT = [2.1, 1.35] as const;
const MORPHEUS_AT = [1.6, 1.85] as const;
const NEO_AT = [2.6, 0.85] as const;
/**
 * Facing each other across the table in profile, as the set was shot, each turned a
 * little toward us so faces and glasses read.
 */
const MORPHEUS_YAW = -1.92;
const NEO_YAW = 0.35;
const SEAT_Z = 0.06;
const RED: Tones = { red: 1, black: 0.1 };
const BLUE: Tones = { blue: 1, black: 0.1 };

// ---- Poses. Morpheus: steepled hands, then both palms open.
const STEEPLE: Pose = pose({
  ...SIT,
  bend: 0.05,
  lSwing: 0.95,
  lOut: -0.15,
  lElbow: 1.45,
  lTwist: 0.5,
  rSwing: 0.95,
  rOut: -0.15,
  rElbow: 1.45,
  rTwist: 0.5,
});
/** Forearms level and both palms flat and open in front of him, so the pills show. */
const PALMS: Pose = pose({
  ...SIT,
  bend: 0.25,
  nod: 0.1,
  lSwing: 0.6,
  rSwing: 0.6,
  lElbow: 1.1,
  rElbow: 1.1,
  lWrist: 0.2,
  rWrist: 0.2,
  lTwist: -0.2,
  rTwist: -0.2,
});
/** Neo: leaning in, elbows on knees, hands clasped. */
const LEAN: Pose = pose({
  ...SIT,
  bend: 0.5,
  nod: -0.15,
  lSwing: 0.55,
  lOut: -0.08,
  lElbow: 1.05,
  lTwist: 0.7,
  rSwing: 0.55,
  rOut: -0.08,
  rElbow: 1.05,
  rTwist: 0.7,
});

const morpheusAt: V3 = [MORPHEUS_AT[0], MORPHEUS_AT[1], SEAT_Z];
const neoAt: V3 = [NEO_AT[0], NEO_AT[1], SEAT_Z];

/** Unit vector from Morpheus to Neo across the table, and the one at right angles to it. */
const ACROSS: readonly [number, number] = (() => {
  const dx = NEO_AT[0] - MORPHEUS_AT[0];
  const dy = NEO_AT[1] - MORPHEUS_AT[1];
  const n = Math.hypot(dx, dy);
  return [dx / n, dy / n];
})();
const BESIDE: readonly [number, number] = [-ACROSS[1], ACROSS[0]];
const over = (along: number, beside: number, z: number): V3 => [
  TABLE_AT[0] + ACROSS[0] * along + BESIDE[0] * beside,
  TABLE_AT[1] + ACROSS[1] * along + BESIDE[1] * beside,
  z,
];
const OFFER_Z = 0.82;
const GLASS_REST: V3 = over(0.14, 0, 0.6);
const GLASS_GRIP = 0.07;
/** Seconds during which the glass is in his hand, and when the lightning falls. */
const GLASS_HELD = [10.6, 15.2] as const;
const FLASHES = [3.2, 11.4, 17.0];

type Side = 'l' | 'r';
const other = (s: Side): Side => (s === 'l' ? 'r' : 'l');

/** Where a hand's palm is in the world, for a figure posed at a place. */
function palmOf(p: Pose, at: V3, yaw: number, body: Look['body'], side: Side): V3 {
  const { J } = solve(pose({ ...p, yaw: p.yaw + yaw }), body);
  const w = J[`${side}Wr`];
  const t = J[`${side}Tip`];
  return [
    at[0] + w[0] * 0.55 + t[0] * 0.45,
    at[1] + w[1] * 0.55 + t[1] * 0.45,
    at[2] + (w[2] + t[2]) / 2 + 0.03,
  ];
}
const miss = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

const mOpts = {
  at: morpheusAt,
  yaw: MORPHEUS_YAW,
  lean: false,
  joint: 'palm' as const,
  ...(MORPHEUS.body ? { body: MORPHEUS.body } : {}),
};
/** Both arms held out over the table, palms up; the pairing that crosses the arms least wins. */
const OFFER: Pose = (() => {
  const near = over(-0.1, 0.15, OFFER_Z);
  const far = over(-0.1, -0.15, OFFER_Z);
  const base: Pose = { ...PALMS, bend: 0.3, lWrist: 0.2, rWrist: 0.2 };
  const build = (l: V3, r: V3) => {
    const q = reach(reach(base, 'l', l, mOpts), 'r', r, mOpts);
    return {
      q,
      err:
        miss(palmOf(q, morpheusAt, MORPHEUS_YAW, MORPHEUS.body, 'l'), l) +
        miss(palmOf(q, morpheusAt, MORPHEUS_YAW, MORPHEUS.body, 'r'), r),
    };
  };
  const a = build(near, far);
  const b = build(far, near);
  return (a.err <= b.err ? a : b).q;
})();
const RED_AT = palmOf(OFFER, morpheusAt, MORPHEUS_YAW, MORPHEUS.body, 'r');

const nOpts = {
  at: neoAt,
  yaw: NEO_YAW,
  lean: true,
  ...(NEO_RED_PILL.body ? { body: NEO_RED_PILL.body } : {}),
};
const tipOf = (p: Pose, side: Side): V3 => {
  const { J } = solve(pose({ ...p, yaw: p.yaw + NEO_YAW }), NEO_RED_PILL.body);
  const t = J[`${side}Tip`];
  return [neoAt[0] + t[0], neoAt[1] + t[1], neoAt[2] + t[2]];
};
/** The hand that comes nearer the target wins, whichever way the figure is turned. */
function nearer(base: Pose, target: V3, o: typeof nOpts, not?: Side): { side: Side; pose: Pose } {
  const tries = (['l', 'r'] as const)
    .filter((s) => s !== not)
    .map((side) => {
      const q = reach(base, side, target, o);
      return { side, pose: q, err: miss(tipOf(q, side), target) };
    });
  return tries.sort((x, y) => x.err - y.err)[0]!;
}

const FROM_OFFER = { ...LEAN, nod: 0.1 };
const takeRed = nearer(FROM_OFFER, RED_AT, nOpts);
const PILL_HAND = takeRed.side;
const TAKE: Pose = takeRed.pose;
const NEO_MOUTH: V3 = (() => {
  const { J, F } = solve(pose({ ...LEAN, bend: 0.25, nod: 0, yaw: NEO_YAW }), NEO_RED_PILL.body);
  const m = add(J.head, apply(F.head, [0, 0.1, -0.07]));
  return [neoAt[0] + m[0], neoAt[1] + m[1], neoAt[2] + m[2]];
})();
const mouthOpts = { ...nOpts, lean: false };
const TO_MOUTH: Pose = reach({ ...LEAN, bend: 0.25, nod: 0 }, PILL_HAND, NEO_MOUTH, mouthOpts);

const GLASS_HAND = other(PILL_HAND);
const gripAt: V3 = [GLASS_REST[0], GLASS_REST[1], GLASS_REST[2] + GLASS_GRIP];
const TO_GLASS: Pose = reach({ ...LEAN, nod: 0.2 }, GLASS_HAND, gripAt, nOpts);
/** The glass held under the mouth: the grip sits a hand's width below the lips. */
const GLASS_AT_MOUTH: V3 = [NEO_MOUTH[0], NEO_MOUTH[1], NEO_MOUTH[2] - 0.1];
const GLASS_UP: Pose = reach(
  { ...LEAN, bend: 0.25, nod: 0 },
  GLASS_HAND,
  GLASS_AT_MOUTH,
  mouthOpts,
);
const GLASS_DRINK: Pose = { ...GLASS_UP, nod: -0.3 };
const SWALLOW: Pose = { ...TO_MOUTH, nod: -0.3 };

/** A capsule lying in a palm, large enough to read from across the room. */
function pill(kit: SceneKit, at: V3, tones: Tones) {
  const [x, y] = kit.iso.pv(at);
  const u = kit.iso.k / 54;
  const pts = ellipsePoints(x, y - 0.4 * u, 1.5 * u, 0.85 * u, 14, 0.35);
  // A ring of paper around it, so a red pill reads on a red palm.
  kit.print.erase(polyPath(ellipsePoints(x, y - 0.4 * u, 2.1 * u, 1.4 * u, 14, 0.35)));
  kit.print.fill(polyPath(pts), tones);
  kit.print.stroke(pts, { w: 0.25 * u, amp: 0, closed: true, taper: 0 });
  kit.print.erase(polyPath(ellipsePoints(x - 0.5 * u, y - 0.75 * u, 0.5 * u, 0.22 * u, 8, 0.35)));
}

/** A tumbler of clear water: just its rim, base and waterline in ink, the glass itself is paper. */
function glassAt(kit: SceneKit, at: V3, tilt = 0) {
  const { iso } = kit;
  const h = 0.17;
  const lean = tilt * 0.07;
  const top: V3 = [at[0] + ACROSS[0] * -lean, at[1] + ACROSS[1] * -lean, at[2] + h];
  const mid = (u: number): V3 => [
    at[0] + (top[0] - at[0]) * u,
    at[1] + (top[1] - at[1]) * u,
    at[2] + h * u,
  ];
  const rim = iso.circle(top, 0.04, 'xy', 14);
  const base = iso.circle(at, 0.032, 'xy', 14);
  const water = iso.circle(mid(0.55), 0.037, 'xy', 14);
  const body = [...base.slice(0, 8), ...rim.slice(0, 8).reverse()];
  kit.print.erase(polyPath(body));
  kit.print.erase(polyPath(rim));
  kit.print.fill(polyPath([...base.slice(0, 8), ...water.slice(0, 8).reverse()]), { blue: 0.28 });
  kit.print.stroke(water.slice(0, 8), { w: 0.2, amp: 0, taper: 0 }, 'blue');
  kit.print.stroke(body, { w: 0.3, amp: 0, closed: true, taper: 0 });
  kit.print.stroke(rim, { w: 0.3, amp: 0, closed: true, taper: 0 });
}

/**
 * The derelict hotel room where Morpheus offers the choice: dark panelling, a carved
 * fireplace, rain and lightning at the tall window, two red wing chairs face to face, a
 * glass of water between them, and a pill in each of his open palms. The rabbit is
 * carved into the cartouche over the mantel.
 */
export const redPillBluePill: SceneDef = {
  id: 'red-pill-blue-pill',
  room: { w: W, d: D, h: H },
  k: 54,
  seed: 1304,
  loop: LOOP,
  poster: 7.0,
  draw(kit) {
    const { iso, print } = kit;
    const r = kit.fixed;

    // ---- Shell.
    const t = 0.16;
    kit.face([iso.p(-t, D, -0.4), iso.p(W, D, -0.4), iso.p(W, D, 0), iso.p(-t, D, 0)], {
      green: 0.6,
      red: 0.3,
      black: 0.4,
    });
    kit.face([iso.p(W, -t, -0.4), iso.p(W, D, -0.4), iso.p(W, D, 0), iso.p(W, -t, 0)], {
      green: 0.6,
      red: 0.3,
      blue: 0.2,
      black: 0.5,
    });
    const floorPts = iso.floor(0, 0, W, D);
    kit.face(floorPts, FLOOR);
    const floor = polyPath(floorPts);
    const back = iso.wallX(0, 0, W, 0, H);
    kit.face(back, PANEL);
    const side = iso.wallY(0, 0, D, 0, H);
    kit.face(side, PANEL_SIDE);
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
      green: 0.6,
      red: 0.3,
      black: 0.5,
    });
    kit.face([iso.p(-t, D, 0), iso.p(0, D, 0), iso.p(0, D, H), iso.p(-t, D, H)], {
      green: 0.6,
      red: 0.3,
      black: 0.4,
    });

    // Floorboards, and the storm light falling in from the window.
    for (let y = 0.2; y < D; y += 0.2)
      kit.line([iso.p(0, y, 0), iso.p(W, y, 0)], 0.22, { amp: 0.12, taper: 0 });
    const pool = iso.p(1.0, 2.1, 0);
    steppedLight(
      print,
      3,
      (i) => ellipsePoints(pool[0] + 20, pool[1], 70 - i * 18, 28 - i * 7, 30, -0.45),
      (i, n) => lightTones(FLOOR, { green: 0.22, blue: 0.1, red: 0.08 }, (i + 1) / n),
      { knockout: true, clip: floor, seed: kit.seed() },
    );

    // Panelling: dado rail, raised fields below and tall fields above, on both walls.
    const panels = (map: (u: number, v: number) => Pt, n: number, skip: (u: number) => boolean) => {
      kit.line([map(0, 0.69), map(1, 0.69)], 0.6, { amp: 0.1 });
      kit.line([map(0, 0.97), map(1, 0.97)], 0.5, { amp: 0.1 });
      for (let i = 0; i < n; i++) {
        const u0 = (i + 0.12) / n;
        const u1 = (i + 0.88) / n;
        if (skip((u0 + u1) / 2)) continue;
        for (const [v0, v1] of [
          [0.74, 0.94],
          [0.08, 0.64],
        ] as const) {
          kit.line([map(u0, v0), map(u1, v0), map(u1, v1), map(u0, v1), map(u0, v0)], 0.3, {
            amp: 0.08,
            taper: 0,
          });
          kit.line([map(u0 + 0.015, v1 - 0.01), map(u1 - 0.015, v1 - 0.01)], 0.25, {
            amp: 0.05,
            taper: 0,
            ink: 'green',
          });
        }
      }
    };
    const backMap = quadMap(sideQuad(kit, '+y', 0, 0, W, 0, H));
    const sideMap = quadMap(sideQuad(kit, '+x', 0, 0, D, 0, H));
    // The back wall reads from the side wall corner (u = 1) toward the right.
    panels(backMap, 7, (u) => (u > 0.6 && u < 0.95) || (u > 0.2 && u < 0.42));
    panels(sideMap, 5, (u) => u > 0.15 && u < 0.75);
    // Damp: the wallpaper above the panels peeling in strips.
    for (let i = 0; i < 10; i++) {
      const u = r();
      const v = 0.75 + r() * 0.2;
      kit.line([backMap(u, v), backMap(u + 0.01, v + 0.05 + r() * 0.05)], 0.4, {
        amp: 0.2,
        ink: 'green',
      });
    }

    // ---- The tall window in the side wall: rain on the glass, a bolt of lightning outside.
    const win = WIN;
    const glass = iso.wallY(0.005, win.y0, win.y1, win.z0, win.z1);
    kit.face(glass, { blue: 0.55, green: 0.35, black: 0.12 });
    const glassClip = polyPath(glass);
    const gc = iso.p(0, (win.y0 + win.y1) / 2, 2.1);
    steppedLight(
      print,
      3,
      (i) => ellipsePoints(gc[0], gc[1], 34 - i * 9, 46 - i * 12, 24),
      (i, n) => lightTones({ blue: 0.55, green: 0.35, black: 0.12 }, { blue: 0.15 }, (i + 1) / n),
      { knockout: true, clip: glassClip, seed: kit.seed() },
    );
    const sm = quadMap(sideQuad(kit, '+x', 0.006, win.y0, win.y1, win.z0, win.z1));
    for (const u of [0.5]) kit.line([sm(u, 0), sm(u, 1)], 0.7, { amp: 0 });
    for (const v of [0.33, 0.66]) kit.line([sm(0, v), sm(1, v)], 0.5, { amp: 0 });
    kit.box(0.0, win.y0 - 0.05, win.z0 - 0.08, 0.12, win.y1 + 0.05, win.z0, {
      red: 0.35,
      green: 0.45,
      black: 0.3,
    });
    // Heavy velvet curtains, half drawn.
    for (const [y0, y1] of [
      [win.y0 - 0.45, win.y0 + 0.05],
      [win.y1 - 0.05, win.y1 + 0.4],
    ] as const) {
      kit.box(0, y0, 0, 0.16, y1, H - 0.1, {
        top: VELVET,
        left: VELVET,
        right: { ...VELVET, black: 0.4 },
      });
      const cm = quadMap(sideQuad(kit, '+x', 0.16, y0, y1, 0, H - 0.1));
      for (let i = 1; i < 5; i++)
        kit.line([cm(i / 5, 0), cm(i / 5 + 0.03, 1)], 0.35, { amp: 0.2, ink: 'blue' });
    }
    kit.box(0, win.y0 - 0.55, H - 0.14, 0.1, win.y1 + 0.5, H - 0.08, { black: 0.7, red: 0.3 });

    // ---- The fireplace, straight behind the table from where we stand.
    const fp = { x0: 0.45, x1: 1.65 };
    kit.box(fp.x0, 0, 0, fp.x1, 0.32, 1.22, {
      top: PANEL,
      left: { red: 0.4, green: 0.5, black: 0.2 },
      right: PANEL_SIDE,
    });
    const fm = quadMap(sideQuad(kit, '+y', 0.32, fp.x0, fp.x1, 0, 1.22));
    kit.face([fm(0.22, 1), fm(0.78, 1), fm(0.78, 0.32), fm(0.5, 0.22), fm(0.22, 0.32)], {
      black: 0.75,
      green: 0.3,
      blue: 0.2,
    });
    for (let i = 0; i < 6; i++)
      kit.line([fm(0.26 + i * 0.09, 0.98), fm(0.26 + i * 0.09, 0.84)], 0.35, { amp: 0 });
    // Fluted pilasters, a carved frieze and the mantel shelf.
    for (const u of [0.08, 0.14, 0.86, 0.92])
      kit.line([fm(u, 0.98), fm(u, 0.12)], 0.3, { amp: 0.05 });
    for (let i = 0; i < 9; i++) {
      const [x, y] = fm(0.2 + i * 0.075, 0.14);
      kit.face(ellipsePoints(x, y, 1.1, 0.7, 10), { red: 0.2, green: 0.3 }, { outline: 0.3 });
    }
    kit.box(fp.x0 - 0.1, 0, 1.22, fp.x1 + 0.1, 0.42, 1.31, {
      top: { red: 0.3, green: 0.4, black: 0.12 },
      left: PANEL,
      right: PANEL_SIDE,
    });
    // Overmantel: a carved panel with the rabbit in its central cartouche.
    kit.box(fp.x0 + 0.08, 0, 1.31, fp.x1 - 0.08, 0.06, 2.55, {
      top: PANEL,
      left: { ...PANEL, black: 0.2 },
      right: PANEL_SIDE,
    });
    const om = quadMap(sideQuad(kit, '+y', 0.06, fp.x0 + 0.08, fp.x1 - 0.08, 1.31, 2.55));
    kit.line(
      [om(0.08, 0.92), om(0.92, 0.92), om(0.92, 0.08), om(0.08, 0.08), om(0.08, 0.92)],
      0.45,
      {
        amp: 0.05,
        taper: 0,
      },
    );
    const cart = ellipsePoints(...om(0.5, 0.48), 9, 11, 28);
    kit.face(cart, { red: 0.45, green: 0.5, black: 0.2 }, { outline: 0.5 });
    for (let i = 0; i < 2; i++) {
      // Scrolling acanthus either side.
      const sx = i ? 1 : -1;
      const pts = [0, 1, 2, 3, 4, 5, 6].map((k) =>
        om(0.5 + sx * (0.12 + k * 0.045), 0.48 + Math.sin(k * 1.1) * 0.12),
      );
      kit.line(pts, 0.5, { amp: 0.1 });
    }
    const [rx, ry] = om(0.5, 0.48);
    whiteRabbit(print, rx - 3.4, ry - 3.6, 7, { seed: kit.seed(), outline: 0.35 });
    // On the mantel: a carriage clock and two candlesticks, long since out.
    kit.box(0.95, 0.12, 1.31, 1.15, 0.28, 1.52, { red: 0.4, green: 0.5, black: 0.3 });
    const cf = ellipsePoints(...iso.p(1.05, 0.281, 1.43), 2.2, 2.2, 14);
    kit.face(cf, { red: 0.05 }, { outline: 0.3 });
    for (const cx of [0.65, 1.45]) {
      kit.box(cx - 0.04, 0.18, 1.31, cx + 0.04, 0.26, 1.6, { red: 0.4, green: 0.55, black: 0.25 });
      kit.box(cx - 0.02, 0.2, 1.6, cx + 0.02, 0.24, 1.75, { red: 0.08 });
    }

    // ---- The mirror over Neo's chair, its glass broken into shards, Neo dark inside it.
    const mir = { x0: 2.25, x1: 3.0, z0: 1.25, z1: 2.55 };
    kit.box(mir.x0 - 0.06, 0, mir.z0 - 0.06, mir.x1 + 0.06, 0.05, mir.z1 + 0.1, {
      red: 0.45,
      green: 0.6,
      black: 0.3,
    });
    const mg = sideQuad(kit, '+y', 0.051, mir.x0, mir.x1, mir.z0, mir.z1);
    kit.face(mg, { green: 0.45, blue: 0.45, black: 0.3 }, { outline: 0.5 });
    const mm = quadMap(mg);
    kit.face(
      ellipsePoints(...mm(0.55, 0.45), 6, 9, 20),
      { black: 0.55, blue: 0.3 },
      { outline: 0 },
    );
    kit.face(
      ellipsePoints(...mm(0.56, 0.28), 2.6, 3, 16),
      { black: 0.55, blue: 0.3 },
      { outline: 0 },
    );
    const hit = mm(0.38, 0.34);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + r() * 0.3;
      const len = 6 + r() * 14;
      kit.line(
        [
          hit,
          [hit[0] + Math.cos(a) * len * 0.5, hit[1] + Math.sin(a) * len * 0.5],
          [hit[0] + Math.cos(a + 0.1) * len, hit[1] + Math.sin(a + 0.1) * len],
        ],
        0.3,
        { amp: 0.1, taper: 0.5 },
      );
    }
    print.clip(polyPath(mg), () => {
      print.erase(polyPath([mm(0.08, 0.1), mm(0.2, 0.08), mm(0.12, 0.5)]));
    });
    // Ornate frame cresting.
    const crest = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((k) =>
      iso.p(
        mir.x0 + (k / 8) * (mir.x1 - mir.x0),
        0.05,
        mir.z1 + 0.1 + Math.sin((k / 8) * Math.PI) * 0.18,
      ),
    );
    kit.line(crest, 0.8, { amp: 0.1 });

    // A door in the far corner of the back wall, ajar onto the dark.
    const door = sideQuad(kit, '+y', 0.004, 3.25, 3.9, 0, 2.3);
    kit.face(door, { black: 0.7, green: 0.3, blue: 0.2 });
    kit.face(
      [iso.p(3.25, 0.01, 0), iso.p(3.45, 0.55, 0), iso.p(3.45, 0.55, 2.3), iso.p(3.25, 0.01, 2.3)],
      PANEL,
    );

    // Plaster fallen from the ceiling, a toppled picture, a standard lamp by the door.
    for (let i = 0; i < 26; i++) {
      const p = iso.p(0.3 + r() * (W - 0.6), 2.4 + r() * (D - 2.5), 0.01);
      const sz = 0.6 + r() * 1.4;
      kit.face(
        ellipsePoints(p[0], p[1], sz, sz * 0.5, 5, r() * 3),
        { red: 0.12, green: 0.15 },
        { outline: 0.25, amp: 0.15 },
      );
    }
    kit.face(
      [
        iso.p(3.3, 2.1, 0.02),
        iso.p(3.85, 1.9, 0.02),
        iso.p(3.9, 2.35, 0.02),
        iso.p(3.35, 2.55, 0.02),
      ],
      { red: 0.45, green: 0.55, black: 0.3 },
      { outline: 0.5 },
    );
    kit.face(
      [
        iso.p(3.38, 2.15, 0.03),
        iso.p(3.8, 2.0, 0.03),
        iso.p(3.84, 2.32, 0.03),
        iso.p(3.42, 2.48, 0.03),
      ],
      { green: 0.4, blue: 0.3, black: 0.2 },
      { outline: 0.3 },
    );
    kit.box(3.6, 0.9, 0, 3.8, 1.1, 0.04, { black: 0.7 });
    kit.box(3.68, 0.98, 0.04, 3.72, 1.02, 1.55, { black: 0.75, red: 0.3 });
    const shade = [
      iso.p(3.5, 0.8, 1.45),
      iso.p(3.9, 1.2, 1.45),
      iso.p(3.83, 1.13, 1.75),
      iso.p(3.57, 0.87, 1.75),
    ];
    kit.face(shade, { red: 0.3, green: 0.25 }, { outline: 0.5 });

    // ---- The rug, the table and the glass of water.
    const rugAt = turned(TABLE_AT[0], TABLE_AT[1], Math.PI / 4);
    const rugPts = [rugAt(-0.9, -1.6), rugAt(0.9, -1.6), rugAt(0.9, 1.6), rugAt(-0.9, 1.6)].map(
      ([x, y]) => iso.p(x, y, 0.004),
    );
    kit.face(rugPts, { red: 0.55, blue: 0.3, black: 0.1 }, { outline: 0.5 });
    const rug = quadMap(rugPts);
    kit.face(
      [rug(0.08, 0.06), rug(0.92, 0.06), rug(0.92, 0.94), rug(0.08, 0.94)],
      { red: 0.5, green: 0.15, blue: 0.4, black: 0.12 },
      { outline: 0.35 },
    );
    for (let i = 0; i < 7; i++) {
      const [x, y] = rug(0.5, 0.15 + i * 0.12);
      kit.face(
        ellipsePoints(x, y, 5, 2.3, 4),
        { green: 0.5, red: 0.3 },
        { outline: 0.25, amp: 0.1 },
      );
    }

    wingChair(kit, MORPHEUS_AT[0], MORPHEUS_AT[1], MORPHEUS_YAW).behind();
    wingChair(kit, NEO_AT[0], NEO_AT[1], NEO_YAW).behind();

    // The pedestal table, set between them.
    const [tx, ty] = TABLE_AT;
    kit.box(tx - 0.12, ty - 0.12, 0, tx + 0.12, ty + 0.12, 0.04, { black: 0.6, red: 0.3 });
    kit.box(tx - 0.03, ty - 0.03, 0.04, tx + 0.03, ty + 0.03, 0.6, {
      red: 0.4,
      green: 0.5,
      black: 0.3,
    });
    kit.face(
      iso.circle([tx, ty, 0.6], 0.24, 'xy', 28),
      { red: 0.4, green: 0.5, black: 0.25 },
      { outline: 0.6 },
    );
  },
  motion: [
    // Rain running down the window, and three strokes of lightning behind it.
    {
      fps: 12,
      draw(kit, t) {
        const { iso, print } = kit;
        const flash = FLASHES.some((f) => t >= f && t < f + 0.25);
        const glass = iso.wallY(0.006, WIN.y0, WIN.y1, WIN.z0, WIN.z1);
        kit.face(glass, flash ? { blue: 0.12 } : { blue: 0.55, green: 0.35, black: 0.12 }, {
          outline: 0.4,
        });
        print.clip(polyPath(glass), () => {
          if (flash) {
            const bolt: Pt[] = [];
            let y = WIN.y0 + 0.4 + (FLASHES.findIndex((f) => t >= f && t < f + 0.25) % 2) * 0.5;
            for (let z = WIN.z1 + 0.1, i = 0; z > WIN.z0 + 0.3; z -= 0.18, i++) {
              y += Math.sin(i * 2.3 + t) * 0.09;
              bolt.push(iso.p(0.007, y, z));
            }
            kit.line(bolt, 1.0, { amp: 0.05, taper: 0.3 });
          }
          // Drops slide down the glass, each in its own lane at its own speed.
          for (let i = 0; i < 46; i++) {
            const lane = (i * 0.618) % 1;
            const speed = 0.25 + ((i * 0.37) % 1) * 0.35;
            const v = (((t * speed + i * 0.173) % 1) + 1) % 1;
            const p = iso.p(
              0.007,
              WIN.y0 + lane * (WIN.y1 - WIN.y0),
              WIN.z1 - v * (WIN.z1 - WIN.z0),
            );
            print.erase(
              polyPath([
                [p[0], p[1]],
                [p[0] + 0.3, p[1]],
                [p[0] + 0.18, p[1] + 2.5],
              ]),
            );
          }
        });
        const sm = quadMap(sideQuad(kit, '+x', 0.008, WIN.y0, WIN.y1, WIN.z0, WIN.z1));
        kit.line([sm(0.5, 0), sm(0.5, 1)], 0.7, { amp: 0 });
        for (const v of [0.33, 0.66]) kit.line([sm(0, v), sm(1, v)], 0.5, { amp: 0 });
      },
    },
    // Two candles guttering on the mantel, and the carriage clock's pendulum: they never stop.
    {
      fps: 8,
      period: 4,
      draw(kit, t) {
        const { iso, print } = kit;
        for (const [i, cx] of [0.65, 1.45].entries()) {
          const [x, y] = iso.p(cx, 0.22, 1.84);
          const sway = Math.sin(t * 7 + i * 2.1) * 0.7 + Math.sin(t * 13 + i) * 0.4;
          const h = 3.6 + Math.sin(t * 9 + i * 1.3) * 0.7;
          print.erase(polyPath(ellipsePoints(x + sway * 0.5, y - h * 0.5, 2.6, h * 0.9, 10)));
          print.fill(polyPath(ellipsePoints(x + sway * 0.5, y - h * 0.5, 1.4, h * 0.6, 10)), {
            red: 0.85,
          });
        }
        const pend = Math.sin((t / 4) * Math.PI * 8) * 0.5;
        const [px, py] = iso.p(1.05, 0.281, 1.43);
        kit.line(
          [
            [px, py - 1.4],
            [px + pend, py + 1.4],
          ],
          0.3,
          { amp: 0, taper: 0 },
        );
      },
    },
    // Morpheus: hands steepled, then the offer, both palms open, a pill in each.
    actor(
      MORPHEUS,
      [
        { t: 0, pose: STEEPLE, at: morpheusAt, yaw: MORPHEUS_YAW },
        { t: 1.0, pose: { ...STEEPLE, turn: 0.08, nod: 0.06 } },
        { t: 2.2, pose: { ...STEEPLE, turn: -0.04 } },
        { t: 3.2, pose: STEEPLE },
        { t: 4.4, pose: OFFER },
        { t: 12.5, pose: OFFER },
        { t: 13.5, pose: { ...OFFER, nod: 0.12 } },
        { t: 15.6, pose: STEEPLE },
        { t: 17.5, pose: { ...STEEPLE, turn: 0.06 } },
        { t: 20, pose: STEEPLE },
      ],
      {
        after: (kit, t, s) => {
          wingChair(kit, MORPHEUS_AT[0], MORPHEUS_AT[1], MORPHEUS_YAW).front();
          if (t < 4.0 || t > 15.4) return;
          const J = placed(kit, s).sk.J;
          const palm = (side: Side): V3 => {
            const w = J[`${side}Wr`];
            const tip = J[`${side}Tip`];
            return [
              s.at[0] + w[0] * 0.55 + tip[0] * 0.45,
              s.at[1] + w[1] * 0.55 + tip[1] * 0.45,
              s.at[2] + (w[2] + tip[2]) / 2 + 0.03,
            ];
          };
          if (t < 7.7) pill(kit, palm('r'), RED);
          if (t < 14.8) pill(kit, palm('l'), BLUE);
        },
      },
    ),
    // Neo: listens, looks from one hand to the other, takes the red pill, swallows it, drinks.
    actor(
      NEO_RED_PILL,
      [
        { t: 0, pose: LEAN, at: neoAt, yaw: NEO_YAW },
        { t: 2.2, pose: { ...LEAN, nod: 0.06 } },
        { t: 4.0, pose: LEAN },
        { t: 5.0, pose: { ...LEAN, turn: 0.35, nod: 0.05 } },
        { t: 6.0, pose: { ...LEAN, turn: -0.3, nod: 0.05 } },
        { t: 6.8, pose: { ...LEAN, turn: 0.3 } },
        { t: 7.6, pose: TAKE },
        { t: 8.0, pose: TAKE },
        { t: 8.9, pose: TO_MOUTH },
        { t: 9.3, pose: TO_MOUTH },
        { t: 9.7, pose: SWALLOW },
        { t: 10.3, pose: TO_GLASS },
        { t: 11.0, pose: TO_GLASS },
        { t: 12.0, pose: GLASS_UP },
        { t: 12.9, pose: GLASS_DRINK },
        { t: 13.8, pose: GLASS_UP },
        { t: 14.7, pose: TO_GLASS },
        { t: 15.3, pose: TO_GLASS },
        { t: 16.5, pose: LEAN },
        { t: 20, pose: LEAN },
      ],
      {
        before: (kit, t) => {
          if (t < GLASS_HELD[0] || t > GLASS_HELD[1]) glassAt(kit, GLASS_REST);
        },
        after: (kit, t, s) => {
          wingChair(kit, NEO_AT[0], NEO_AT[1], NEO_YAW).front();
          const J = placed(kit, s).sk.J;
          const tipOf = (side: Side): V3 => [
            s.at[0] + J[`${side}Tip`][0],
            s.at[1] + J[`${side}Tip`][1],
            s.at[2] + J[`${side}Tip`][2],
          ];
          if (t >= 7.8 && t < 9.5) pill(kit, tipOf(PILL_HAND), RED);
          if (t >= GLASS_HELD[0] && t <= GLASS_HELD[1]) {
            const g = tipOf(GLASS_HAND);
            glassAt(kit, [g[0], g[1], g[2] - GLASS_GRIP], t > 12.2 && t < 13.7 ? 1 : 0);
          }
        },
      },
    ),
  ],
};
