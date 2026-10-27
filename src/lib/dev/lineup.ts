import { CROUCH, SIT, STAND } from '@engine/figure/poses';
import type { Look } from '@engine/figure/look';
import type { Pose } from '@engine/figure/skeleton';
import type { SceneDef } from '@engine/types';

/** Every title's cast, found by convention at `src/titles/<id>/figures/cast.ts`. */
const casts = import.meta.glob<Record<string, unknown>>('../../titles/*/figures/cast.ts');

const isLook = (v: unknown): v is Look =>
  typeof v === 'object' && v !== null && 'skin' in v && 'top' in v && 'legs' in v;

const POSES: Record<string, Pose> = { stand: STAND, sit: SIT, crouch: CROUCH };

/**
 * A scene that stands a title's whole cast in a row, facing the viewer, for judging
 * likenesses up close. `turn` rotates everyone (radians); `only` filters by export name.
 */
export async function lineup(
  title: string,
  { k = 150, turn = 0, only = '', pose = 'stand' } = {},
): Promise<SceneDef | null> {
  const load = casts[`../../titles/${title}/figures/cast.ts`];
  if (!load) return null;
  const mod = await load();
  const filter = only ? only.toUpperCase().split(',') : null;
  const looks = Object.entries(mod).filter(
    (e): e is [string, Look] => isLook(e[1]) && (!filter || filter.includes(e[0])),
  );
  const gap = 0.75;
  // Facing (+1, +1) looks straight at the dimetric camera.
  const yaw = -Math.PI / 4 + turn;
  return {
    id: 'cast',
    room: { w: looks.length * gap + 0.3, d: 0.9, h: 0 },
    k,
    seed: 7,
    pad: { top: 2.1 * k * 1.2247 },
    draw(kit) {
      kit.face(kit.iso.floor(0, 0, kit.room.w, kit.room.d), { black: 0.05 }, { outline: 0.5 });
      looks.forEach(([, look], i) => {
        // Along the row diagonal so nobody overlaps on screen.
        kit.figure([0.45 + i * gap, 0.45, 0], POSES[pose] ?? STAND, look, yaw);
      });
    },
  };
}
