import { drawRoom } from '@engine/iso/room';
import type { SceneDef } from '@engine/types';
import { whiteRabbit } from '../lib/rabbit';

const BAND_TONES = [
  {
    floor: { green: 0.3, black: 0.08 },
    back: { green: 0.55, black: 0.2 },
    side: { green: 0.5, blue: 0.3, black: 0.25 },
  },
  {
    floor: { blue: 0.28, black: 0.06 },
    back: { blue: 0.55, black: 0.2 },
    side: { blue: 0.5, green: 0.3, black: 0.25 },
  },
  {
    floor: { red: 0.25, black: 0.06 },
    back: { red: 0.45, blue: 0.2, black: 0.15 },
    side: { red: 0.4, blue: 0.35, black: 0.25 },
  },
] as const;

/** An empty room in the band's colours, holding a scene's place on the sheet. */
export function placeholder(id: string, band: 0 | 1 | 2, seed: number): SceneDef {
  const t = BAND_TONES[band];
  return {
    id,
    room: { w: 6.4, d: 5, h: 2.7 },
    seed,
    draw(kit) {
      drawRoom(kit, {
        floor: t.floor,
        backWall: t.back,
        sideWall: t.side,
        slabFront: { ...t.side, black: 0.4 },
        slabSide: { ...t.side, black: 0.6 },
      });
      const [x, y] = kit.iso.p(3.2, 0, 1.6);
      whiteRabbit(kit.print, x - 9, y - 9, 18, { seed: kit.seed() });
    },
  };
}
