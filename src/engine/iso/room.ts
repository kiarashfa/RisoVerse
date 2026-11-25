import { polyPath } from '../geom';
import type { Tones } from '../ink/inks';
import type { SceneKit } from '../types';

export interface RoomMaterials {
  floor: Tones;
  /** The wall along x at y = 0, seen from the front. */
  backWall?: Tones | null;
  /** The wall along y at x = 0, seen from the side. */
  sideWall?: Tones | null;
  /** Section cut through the wall tops: usually solid key ink. */
  cut?: Tones;
  slabFront: Tones;
  slabSide: Tones;
}

export interface RoomPaths {
  floor: Path2D;
  backWall: Path2D | null;
  sideWall: Path2D | null;
}

/**
 * A cut-away dollhouse room: the slab it stands on, the floor, and up to two back walls
 * with their cut tops showing. Returns clip paths for painting light onto each surface.
 */
export function drawRoom(
  kit: SceneKit,
  m: RoomMaterials,
  { thickness = 0.16, slab = 0.4 } = {},
): RoomPaths {
  const { iso } = kit;
  const { w, d, h } = kit.room;
  const t = thickness;
  const back = m.backWall ? t : 0;
  const side = m.sideWall ? t : 0;
  kit.face(
    [iso.p(-side, d, -slab), iso.p(w, d, -slab), iso.p(w, d, 0), iso.p(-side, d, 0)],
    m.slabFront,
  );
  kit.face(
    [iso.p(w, -back, -slab), iso.p(w, d, -slab), iso.p(w, d, 0), iso.p(w, -back, 0)],
    m.slabSide,
  );
  const floorPts = iso.floor(0, 0, w, d);
  kit.face(floorPts, m.floor);
  let backWall: Path2D | null = null;
  let sideWall: Path2D | null = null;
  const cut = m.cut ?? { [kit.print.key]: 1 };
  if (m.backWall) {
    const pts = iso.wallX(0, 0, w, 0, h);
    kit.face(pts, m.backWall);
    backWall = polyPath(pts);
    kit.face([iso.p(-side, -t, h), iso.p(w, -t, h), iso.p(w, 0, h), iso.p(0, 0, h)], cut, {
      outline: 0.8,
    });
    kit.face([iso.p(w, -t, 0), iso.p(w, 0, 0), iso.p(w, 0, h), iso.p(w, -t, h)], m.slabSide);
  }
  if (m.sideWall) {
    const pts = iso.wallY(0, 0, d, 0, h);
    kit.face(pts, m.sideWall);
    sideWall = polyPath(pts);
    kit.face([iso.p(-t, -back, h), iso.p(0, 0, h), iso.p(0, d, h), iso.p(-t, d, h)], cut, {
      outline: 0.8,
    });
    kit.face([iso.p(-t, d, 0), iso.p(0, d, 0), iso.p(0, d, h), iso.p(-t, d, h)], m.slabFront);
  }
  return { floor: polyPath(floorPts), backWall, sideWall };
}
