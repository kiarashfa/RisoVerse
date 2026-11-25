import { LEAN_BACK, AIM } from '@engine/figure/poses';
import { polyPath, type Pt } from '@engine/geom';
import { drawRoom } from '@engine/iso/room';
import { steppedLight } from '@engine/light/rings';
import type { SceneDef } from '@engine/types';
import { AGENT, NEO } from '../figures/cast';
import { whiteRabbit } from '../lib/rabbit';

const NEO_AT = [2.0, 2.9, 0] as const;
const AGENT_AT = [5.0, 1.0, 0] as const;

/**
 * The landing-page miniature: the rooftop dodge. Neo bends back under the bullets while
 * an Agent fires across the roof; each round drags a stepped ripple behind it.
 */
export const plateRooftop: SceneDef = {
  id: 'plate-rooftop',
  room: { w: 6.2, d: 5, h: 1.05 },
  k: 40,
  seed: 1999,
  pad: { top: 70 },
  draw(kit) {
    const { iso } = kit;
    const concrete = { green: 0.28, black: 0.1 };
    drawRoom(kit, {
      floor: concrete,
      backWall: { green: 0.5, black: 0.18 },
      sideWall: { green: 0.45, blue: 0.3, black: 0.25 },
      slabFront: { green: 0.7, blue: 0.45, black: 0.35 },
      slabSide: { green: 0.65, blue: 0.55, black: 0.55 },
    });
    // Tar seams across the roof.
    for (let x = 0.8; x < 6.2; x += 1.25)
      kit.line([iso.p(x, 0, 0), iso.p(x, 5, 0)], 0.5, { amp: 0.3 });
    for (let y = 1.1; y < 5; y += 1.3)
      kit.line([iso.p(0, y, 0), iso.p(6.2, y, 0)], 0.5, { amp: 0.3 });

    // Water tank on its stand, back corner.
    for (const [x, y] of [
      [0.35, 0.35],
      [1.45, 0.35],
      [0.35, 1.25],
      [1.45, 1.25],
    ] as const)
      kit.box(x, y, 0, x + 0.08, y + 0.08, 1.6, { black: 0.8 });
    const tank: Pt[] = [];
    for (let i = 0; i <= 24; i++) {
      const a = -Math.PI * 0.25 + (i / 24) * Math.PI;
      tank.push(iso.p(0.95 + Math.cos(a) * 0.62, 0.85 + Math.sin(a) * 0.62, 1.6));
    }
    for (let i = 24; i >= 0; i--) {
      const a = -Math.PI * 0.25 + (i / 24) * Math.PI;
      tank.push(iso.p(0.95 + Math.cos(a) * 0.62, 0.85 + Math.sin(a) * 0.62, 3.0));
    }
    kit.face(tank, { red: 0.4, green: 0.45, black: 0.2 });
    kit.face(iso.circle([0.95, 0.85, 3.0], 0.62, 'xy', 32), { red: 0.3, green: 0.3, black: 0.1 });
    kit.face(iso.circle([0.95, 0.85, 3.25], 0.3, 'xy', 24), { red: 0.5, green: 0.5, black: 0.3 });

    // Ventilation housing, with a rabbit sticker only legible up close.
    kit.box(3.6, 3.7, 0, 4.6, 4.6, 0.8, { green: 0.3, blue: 0.2, black: 0.15 });
    const [rx, ry] = iso.p(4.6, 4.05, 0.55);
    whiteRabbit(kit.print, rx - 3, ry - 3, 4.5, { seed: kit.seed() });

    // The shot: from the Agent's muzzle toward Neo's chest.
    const from = [AGENT_AT[0] - 0.55, AGENT_AT[1] + 0.35, 1.45] as const;
    const to = [NEO_AT[0] + 0.2, NEO_AT[1] - 0.05, 1.05] as const;
    kit.figure(AGENT_AT, AIM, AGENT, Math.atan2(-(to[0] - AGENT_AT[0]), to[1] - AGENT_AT[1]));
    kit.figure(
      NEO_AT,
      LEAN_BACK,
      NEO,
      Math.atan2(-(AGENT_AT[0] - NEO_AT[0]), AGENT_AT[1] - NEO_AT[1]),
    );

    for (const t of [0.3, 0.52, 0.74]) {
      const c = iso.p(
        from[0] + (to[0] - from[0]) * t,
        from[1] + (to[1] - from[1]) * t,
        from[2] + (to[2] - from[2]) * t,
      );
      const dir = [
        iso.p(...to)[0] - iso.p(...from)[0],
        iso.p(...to)[1] - iso.p(...from)[1],
      ] as const;
      const len = Math.hypot(dir[0], dir[1]);
      const ux = dir[0] / len;
      const uy = dir[1] / len;
      // Bullet-time ripple: stepped rings trailing each round, never a smooth blur.
      steppedLight(
        kit.print,
        3,
        (i) => {
          const r = 9 - i * 2.6;
          const pts: Pt[] = [];
          for (let a = 0; a < 28; a++) {
            const th = (a / 28) * Math.PI * 2;
            const lx = Math.cos(th) * r * 0.35 - 3 - i;
            const ly = Math.sin(th) * r;
            pts.push([c[0] + ux * lx - uy * ly, c[1] + uy * lx + ux * ly]);
          }
          return pts;
        },
        (i) => ({ green: 0.12 + i * 0.12 }),
        { seed: kit.seed() },
      );
      const tip: Pt = [c[0] + ux * 3.2, c[1] + uy * 3.2];
      const wedge: Pt[] = [
        tip,
        [c[0] - uy * 1.1, c[1] + ux * 1.1],
        [c[0] - ux * 2.4, c[1] - uy * 2.4],
        [c[0] + uy * 1.1, c[1] - ux * 1.1],
      ];
      kit.print.fill(polyPath(wedge), { black: 1 });
    }
  },
};
